-- Additive Sprint 15 repairs. Apply after 0002; never rewrite prior migrations.
ALTER TABLE public.estimate_scopes ADD COLUMN is_selected boolean NOT NULL DEFAULT false;

-- All child writes serialize on the version, including a concurrent lock/revision.
CREATE OR REPLACE FUNCTION public.assert_estimate_editable(_version_id uuid)
RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_status text;
BEGIN
  SELECT status INTO v_status FROM public.estimate_versions WHERE id = _version_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Estimate version not found.'; END IF;
  IF v_status NOT IN ('DRAFT', 'IN_REVIEW') THEN
    RAISE EXCEPTION 'This estimate version is locked. Create a revision to make changes.';
  END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.guard_locked_version()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_id uuid; parent_version uuid; parent_scope uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.id <> OLD.id OR NEW.version_id <> OLD.version_id) THEN
    RAISE EXCEPTION 'Estimate records cannot move between versions. Create a revision instead.';
  END IF;
  v_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.version_id ELSE NEW.version_id END;
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM public.estimate_versions WHERE id = v_id) THEN RETURN OLD; END IF;
  PERFORM public.assert_estimate_editable(v_id);
  IF TG_TABLE_NAME = 'estimate_factor_applications' AND TG_OP <> 'DELETE' THEN
    IF NEW.scope_id IS NOT NULL THEN
      SELECT version_id INTO parent_version FROM public.estimate_scopes WHERE id = NEW.scope_id;
      IF parent_version IS DISTINCT FROM NEW.version_id THEN
        RAISE EXCEPTION 'Factor scope must belong to the same estimate version.';
      END IF;
    END IF;
    IF NEW.cost_line_id IS NOT NULL THEN
      SELECT s.version_id, s.id INTO parent_version, parent_scope
      FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id
      WHERE l.id = NEW.cost_line_id;
      IF parent_version IS DISTINCT FROM NEW.version_id
         OR (NEW.scope_id IS NOT NULL AND NEW.scope_id <> parent_scope) THEN
        RAISE EXCEPTION 'Factor line must belong to the same estimate version and scope.';
      END IF;
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.guard_locked_cost_line()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.id <> OLD.id OR NEW.scope_id <> OLD.scope_id) THEN
    RAISE EXCEPTION 'Cost lines cannot move between scopes. Create a revision instead.';
  END IF;
  SELECT version_id INTO v_id FROM public.estimate_scopes
  WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.scope_id ELSE NEW.scope_id END;
  -- A cascading delete of a draft scope has already passed its version guard.
  IF v_id IS NOT NULL THEN PERFORM public.assert_estimate_editable(v_id); END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.guard_version_row()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status NOT IN ('DRAFT', 'IN_REVIEW') THEN
      RAISE EXCEPTION 'A locked estimate version cannot be deleted.';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.status NOT IN ('DRAFT','IN_REVIEW','APPROVED','SENT','SUPERSEDED','ACCEPTED','REJECTED') THEN
    RAISE EXCEPTION 'Invalid estimate status.';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' THEN RAISE EXCEPTION 'New versions must start as drafts.'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.id <> OLD.id OR NEW.estimate_id <> OLD.estimate_id
     OR NEW.version_number <> OLD.version_number OR NEW.source_version_id IS DISTINCT FROM OLD.source_version_id THEN
    RAISE EXCEPTION 'Estimate version identity cannot change.';
  END IF;
  IF NEW.status <> OLD.status AND NOT (
    (OLD.status = 'DRAFT' AND NEW.status = 'IN_REVIEW') OR
    (OLD.status = 'IN_REVIEW' AND NEW.status IN ('DRAFT','APPROVED')) OR
    (OLD.status = 'APPROVED' AND NEW.status IN ('SENT','SUPERSEDED')) OR
    (OLD.status = 'SENT' AND NEW.status IN ('ACCEPTED','REJECTED','SUPERSEDED'))
  ) THEN RAISE EXCEPTION 'Invalid estimate status transition. Create a revision instead.'; END IF;

  IF OLD.status NOT IN ('DRAFT', 'IN_REVIEW') AND
    (to_jsonb(NEW) - ARRAY['status','sent_at','accepted_at','updated_at']) IS DISTINCT FROM
    (to_jsonb(OLD) - ARRAY['status','sent_at','accepted_at','updated_at']) THEN
    RAISE EXCEPTION 'A locked estimate snapshot cannot change. Create a revision instead.';
  END IF;
  IF OLD.status = 'ACCEPTED' AND
    (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    RAISE EXCEPTION 'An accepted estimate version is permanently locked.';
  END IF;
  IF NEW.status = 'APPROVED' AND OLD.status <> 'APPROVED' THEN
    IF NEW.selling_price <= 0 OR NEW.selling_price >= 'Infinity'::numeric THEN
      RAISE EXCEPTION 'Approval requires a positive selling price.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.estimate_scopes WHERE version_id = NEW.id) THEN
      RAISE EXCEPTION 'Approval requires at least one scope.';
    END IF;
    NEW.approved_at := now();
    NEW.approved_by := auth.uid();
  END IF;
  IF NEW.status NOT IN ('DRAFT','IN_REVIEW') AND NEW.locked_at IS NULL THEN NEW.locked_at := now(); END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER guard_version_row ON public.estimate_versions;
CREATE TRIGGER guard_version_row BEFORE INSERT OR UPDATE OR DELETE ON public.estimate_versions
FOR EACH ROW EXECUTE FUNCTION public.guard_version_row();

-- Preserve legacy data; validate new/changed values without rewriting history.
ALTER TABLE public.estimate_scopes ADD CONSTRAINT estimate_scope_quantity_valid
CHECK (quantity >= 0 AND quantity < 'Infinity'::numeric) NOT VALID;
ALTER TABLE public.estimate_scopes ADD CONSTRAINT estimate_scope_class_valid CHECK (
  execution_method IN ('SELF_PERFORM','SUBCONTRACT','HYBRID') AND
  commercial_class IN ('BASE','OPTIONAL','ALTERNATE','EXCLUDED')
) NOT VALID;
ALTER TABLE public.estimate_versions ADD CONSTRAINT estimate_version_totals_valid CHECK (
  selling_price >= 0 AND selling_price < 'Infinity'::numeric AND
  projected_cost >= 0 AND projected_cost < 'Infinity'::numeric AND
  projected_profit > '-Infinity'::numeric AND projected_profit < 'Infinity'::numeric AND
  projected_margin > '-Infinity'::numeric AND projected_margin < 'Infinity'::numeric AND
  projected_markup > '-Infinity'::numeric AND projected_markup < 'Infinity'::numeric
) NOT VALID;
ALTER TABLE public.estimate_cost_lines ADD CONSTRAINT estimate_line_inputs_valid CHECK (
  quantity >= 0 AND quantity < 'Infinity'::numeric AND
  unit_cost >= 0 AND unit_cost < 'Infinity'::numeric AND
  crew_size >= 0 AND crew_size < 'Infinity'::numeric AND
  duration >= 0 AND duration < 'Infinity'::numeric AND
  waste_factor >= 0 AND waste_factor < 'Infinity'::numeric AND
  burden_factor >= 0 AND burden_factor < 'Infinity'::numeric AND
  allowance_amount >= 0 AND allowance_amount < 'Infinity'::numeric
) NOT VALID;
ALTER TABLE public.estimate_cost_lines ADD CONSTRAINT estimate_line_class_valid CHECK (
  line_type IN ('MATERIAL','LABOR','EQUIPMENT','OTHER','SUBCONTRACT','ALLOWANCE') AND
  responsibility IN ('DPG','SUBCONTRACTOR','CUSTOMER','OTHER')
) NOT VALID;
ALTER TABLE public.estimate_factor_applications ADD CONSTRAINT estimate_factor_inputs_valid CHECK (
  value >= 0 AND value < 'Infinity'::numeric AND
  factor_type IN ('PERCENTAGE','FLAT','UNIT_BASED') AND
  calculation_mode IN ('ADDITIVE','COMPOUND') AND
  (factor_type <> 'UNIT_BASED' OR scope_id IS NOT NULL OR cost_line_id IS NOT NULL)
) NOT VALID;

-- One transaction: either all scopes/lines/factors are copied or none are.
-- SECURITY INVOKER retains the caller's existing grants and RLS policies.
CREATE OR REPLACE FUNCTION public.clone_estimate_revision(_source_version_id uuid, _revision_reason text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public' AS $$
DECLARE
  source public.estimate_versions%ROWTYPE;
  new_version_id uuid := gen_random_uuid();
  next_number integer;
  scope_map jsonb := '{}'; line_map jsonb := '{}';
  item record; new_id uuid;
BEGIN
  IF NOT COALESCE(public.can_write('estimating'), false) THEN
    RAISE EXCEPTION 'Estimating write permission is required.';
  END IF;
  IF btrim(COALESCE(_revision_reason, '')) = '' THEN RAISE EXCEPTION 'A revision reason is required.'; END IF;
  -- Serialize revision numbers per estimate before locking the source snapshot.
  PERFORM 1 FROM public.estimates WHERE id = (
    SELECT estimate_id FROM public.estimate_versions WHERE id = _source_version_id
  ) FOR UPDATE;
  SELECT * INTO source FROM public.estimate_versions WHERE id = _source_version_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Source estimate version not found.'; END IF;
  SELECT COALESCE(max(version_number), 0) + 1 INTO next_number
  FROM public.estimate_versions WHERE estimate_id = source.estimate_id;
  INSERT INTO public.estimate_versions SELECT (jsonb_populate_record(NULL::public.estimate_versions,
    to_jsonb(source) || jsonb_build_object(
      'id', new_version_id, 'version_number', next_number, 'status', 'DRAFT',
      'source_version_id', source.id, 'revision_reason', btrim(_revision_reason),
      'created_by', auth.uid(), 'created_at', now(), 'updated_at', now(),
      'locked_at', NULL, 'approved_at', NULL, 'approved_by', NULL, 'accepted_at', NULL, 'sent_at', NULL
    ))).*;
  FOR item IN SELECT * FROM public.estimate_scopes WHERE version_id = source.id ORDER BY sort_order, id LOOP
    new_id := gen_random_uuid();
    scope_map := scope_map || jsonb_build_object(item.id::text, new_id);
    INSERT INTO public.estimate_scopes SELECT (jsonb_populate_record(NULL::public.estimate_scopes,
      to_jsonb(item) || jsonb_build_object('id', new_id, 'version_id', new_version_id, 'created_at', now(), 'updated_at', now()))).*;
  END LOOP;
  FOR item IN SELECT l.* FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id
    WHERE s.version_id = source.id ORDER BY l.sort_order, l.id LOOP
    new_id := gen_random_uuid();
    line_map := line_map || jsonb_build_object(item.id::text, new_id);
    INSERT INTO public.estimate_cost_lines SELECT (jsonb_populate_record(NULL::public.estimate_cost_lines,
      to_jsonb(item) || jsonb_build_object('id', new_id, 'scope_id', scope_map ->> item.scope_id::text,
        'created_at', now(), 'updated_at', now()))).*;
  END LOOP;
  FOR item IN SELECT * FROM public.estimate_factor_applications WHERE version_id = source.id ORDER BY sort_order, id LOOP
    INSERT INTO public.estimate_factor_applications SELECT (jsonb_populate_record(NULL::public.estimate_factor_applications,
      to_jsonb(item) || jsonb_build_object('id', gen_random_uuid(), 'version_id', new_version_id,
        'scope_id', scope_map ->> item.scope_id::text, 'cost_line_id', line_map ->> item.cost_line_id::text,
        'created_at', now()))).*;
  END LOOP;
  INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, previous_value, new_value)
  VALUES (auth.uid(), 'ESTIMATE_REVISION_CREATED', 'estimate_version', new_version_id,
    'Version ' || next_number, source.id::text, new_version_id::text);
  RETURN new_version_id;
END; $$;
REVOKE ALL ON FUNCTION public.clone_estimate_revision(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clone_estimate_revision(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.audit_estimate_component()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, previous_value, new_value)
  VALUES (auth.uid(), 'ESTIMATE_COMPONENT_' || TG_OP, TG_TABLE_NAME,
    CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END, TG_TABLE_NAME,
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD)::text END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW)::text END);
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER audit_estimate_scopes AFTER INSERT OR UPDATE OR DELETE ON public.estimate_scopes
FOR EACH ROW EXECUTE FUNCTION public.audit_estimate_component();
CREATE TRIGGER audit_estimate_lines AFTER INSERT OR UPDATE OR DELETE ON public.estimate_cost_lines
FOR EACH ROW EXECUTE FUNCTION public.audit_estimate_component();
CREATE TRIGGER audit_estimate_factors AFTER INSERT OR UPDATE OR DELETE ON public.estimate_factor_applications
FOR EACH ROW EXECUTE FUNCTION public.audit_estimate_component();
