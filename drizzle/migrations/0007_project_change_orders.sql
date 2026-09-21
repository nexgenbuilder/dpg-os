-- Track approved contract AND cost changes separately from the accepted baseline.
-- Preserve earlier change orders as recorded; an absent earlier cost is unknown.
CREATE TABLE public.change_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  change_order_id uuid NOT NULL REFERENCES public.change_orders(id),
  project_id uuid NOT NULL REFERENCES public.projects(id),
  action text NOT NULL,
  previous_record jsonb,
  record jsonb NOT NULL,
  actor_id uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.change_order_events(change_order_id, project_id, action, record)
SELECT id, project_id, 'EARLIER_RECORD', to_jsonb(c) FROM public.change_orders c;
ALTER TABLE public.change_order_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "change order history read" ON public.change_order_events FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.change_order_events TO authenticated;
GRANT ALL ON public.change_order_events TO service_role;
CREATE TRIGGER change_order_history_locked BEFORE UPDATE OR DELETE ON public.change_order_events
FOR EACH ROW EXECUTE FUNCTION public.guard_original_project_budget();
CREATE INDEX change_order_events_order_idx ON public.change_order_events(change_order_id, created_at);

ALTER TABLE public.change_orders
  ADD COLUMN cost_impact numeric(12,2),
  ADD COLUMN cost_notes text NOT NULL DEFAULT '',
  ADD COLUMN is_legacy boolean NOT NULL DEFAULT false,
  ADD COLUMN revision integer NOT NULL DEFAULT 0,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN approved_on date,
  ADD COLUMN approved_by uuid REFERENCES public.profiles(id),
  ADD COLUMN approval_reference text,
  ADD COLUMN approval_review_token text,
  ADD COLUMN cost_recorded_by uuid REFERENCES public.profiles(id),
  ADD COLUMN cost_recorded_at timestamptz,
  ADD COLUMN adjusts_change_order_id uuid REFERENCES public.change_orders(id);
UPDATE public.change_orders SET is_legacy = true;
ALTER TABLE public.change_orders ALTER COLUMN status SET DEFAULT 'DRAFT';
ALTER TABLE public.change_orders ADD CONSTRAINT change_order_amounts_finite
CHECK (amount > '-Infinity'::numeric AND amount < 'Infinity'::numeric AND
  (cost_impact IS NULL OR (cost_impact > '-Infinity'::numeric AND cost_impact < 'Infinity'::numeric))) NOT VALID;
CREATE INDEX change_orders_project_status_idx ON public.change_orders(project_id, status);

CREATE FUNCTION public.can_manage_change_orders() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NOT NULL AND COALESCE(public.can_write('finance') OR
    (public.can_write('projects') AND public.can_write('estimating')), false);
$$;
REVOKE ALL ON FUNCTION public.can_manage_change_orders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_change_orders() TO authenticated;
-- All client changes use the checked, revision-aware RPCs below.
DROP POLICY "cos write" ON public.change_orders;
REVOKE INSERT, UPDATE, DELETE ON public.change_orders FROM authenticated;

CREATE FUNCTION public.validate_change_order_amounts(_amount numeric, _cost numeric) RETURNS void
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF _amount IS NULL OR _cost IS NULL OR NOT
    (_amount > '-Infinity'::numeric AND _amount < 'Infinity'::numeric AND
     _cost > '-Infinity'::numeric AND _cost < 'Infinity'::numeric) OR
    abs(_amount) > 9999999999.99 OR abs(_cost) > 9999999999.99 OR
    _amount <> round(_amount, 2) OR _cost <> round(_cost, 2) THEN
    RAISE EXCEPTION 'Enter a contract change and cost change in dollars, with up to two decimal places. Use zero when there is no change.';
  END IF;
END; $$;

CREATE FUNCTION public.guard_project_change_order() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE project_state text;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Change orders stay in history. Discard a draft or create an adjustment.'; END IF;
  SELECT status::text INTO project_state FROM public.projects WHERE id = NEW.project_id FOR UPDATE;
  IF project_state IN ('COMPLETE','CANCELLED') THEN RAISE EXCEPTION 'This project is closed. Reopen it before changing its budget.'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'DRAFT' OR NEW.is_legacy OR NEW.revision <> 0 THEN RAISE EXCEPTION 'New change orders must start as drafts.'; END IF;
  ELSE
    IF (to_jsonb(NEW) - ARRAY['description','amount','cost_impact','cost_notes','status','approved_at','approved_on','approved_by','approval_reference','approval_review_token','cost_recorded_at','cost_recorded_by','revision','updated_at']) IS DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['description','amount','cost_impact','cost_notes','status','approved_at','approved_on','approved_by','approval_reference','approval_review_token','cost_recorded_at','cost_recorded_by','revision','updated_at']) THEN
      RAISE EXCEPTION 'A change order cannot move projects or rewrite its identity or origin.';
    END IF;
    IF OLD.status = 'APPROVED' THEN
      IF NOT (OLD.is_legacy AND OLD.cost_impact IS NULL AND NEW.cost_impact IS NOT NULL AND btrim(NEW.cost_notes) <> '') OR
        (to_jsonb(NEW) - ARRAY['cost_impact','cost_notes','cost_recorded_at','cost_recorded_by','revision','updated_at']) IS DISTINCT FROM
        (to_jsonb(OLD) - ARRAY['cost_impact','cost_notes','cost_recorded_at','cost_recorded_by','revision','updated_at']) THEN
        RAISE EXCEPTION 'Approved changes are locked. Create a separate adjustment.';
      END IF;
    ELSIF OLD.status NOT IN ('DRAFT','SENT') THEN
      RAISE EXCEPTION 'This earlier or closed change order is read only. Create a new draft.';
    ELSIF OLD.status = NEW.status AND OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'Return this change order to draft before editing.';
    ELSIF OLD.status IS DISTINCT FROM NEW.status AND NOT (
      (OLD.status = 'DRAFT' AND NEW.status IN ('SENT','APPROVED','VOID')) OR
      (OLD.status = 'SENT' AND NEW.status IN ('DRAFT','APPROVED','DECLINED','VOID'))) THEN
      RAISE EXCEPTION 'This change order status transition is not allowed.';
    END IF;
    IF OLD.status <> 'APPROVED' AND OLD.status IS DISTINCT FROM NEW.status AND
      (NEW.amount IS DISTINCT FROM OLD.amount OR NEW.cost_impact IS DISTINCT FROM OLD.cost_impact OR
       NEW.description IS DISTINCT FROM OLD.description OR NEW.cost_notes IS DISTINCT FROM OLD.cost_notes) THEN
      RAISE EXCEPTION 'Save the draft amounts before reviewing a status change.';
    END IF;
    NEW.revision := OLD.revision + 1;
  END IF;
  IF NEW.status = 'APPROVED' AND (TG_OP = 'INSERT' OR OLD.status <> 'APPROVED') THEN
    IF NEW.cost_impact IS NULL OR NEW.approved_on IS NULL OR NEW.approved_on > current_date OR
      btrim(COALESCE(NEW.approval_reference, '')) = '' OR NEW.approved_by IS NULL OR NEW.approval_review_token IS NULL THEN
      RAISE EXCEPTION 'Review the cost impact and record the customer approval date and reference.';
    END IF;
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END; $$;
CREATE TRIGGER change_order_guard BEFORE INSERT OR UPDATE OR DELETE ON public.change_orders
FOR EACH ROW EXECUTE FUNCTION public.guard_project_change_order();

CREATE FUNCTION public.audit_project_change_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE event_action text;
BEGIN
  event_action := CASE WHEN TG_OP = 'INSERT' THEN 'DRAFT_CREATED'
    WHEN NEW.status IS DISTINCT FROM OLD.status THEN NEW.status
    WHEN OLD.status = 'APPROVED' THEN 'EARLIER_COST_RECORDED' ELSE 'DRAFT_EDITED' END;
  INSERT INTO public.change_order_events(change_order_id, project_id, action, previous_record, record, actor_id)
  VALUES (NEW.id, NEW.project_id, event_action, CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END, to_jsonb(NEW), auth.uid());
  INSERT INTO public.audit_events(actor_id, action, record_type, record_id, record_label, previous_value, new_value)
  VALUES(auth.uid(), 'CHANGE_ORDER_' || event_action, 'change_order', NEW.id, NEW.code,
    CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD)::text END, to_jsonb(NEW)::text);
  INSERT INTO public.activities(related_type, related_id, activity_type, title, actor_id)
  VALUES ('project', NEW.project_id, 'PROJECT_UPDATED', NEW.code || ': ' || lower(replace(event_action, '_', ' ')), auth.uid());
  RETURN NEW;
END; $$;
CREATE TRIGGER change_order_audit AFTER INSERT OR UPDATE ON public.change_orders
FOR EACH ROW EXECUTE FUNCTION public.audit_project_change_order();

CREATE FUNCTION public.save_project_change_order(_id uuid, _project_id uuid, _expected_revision integer,
  _description text, _amount numeric, _cost_impact numeric, _cost_notes text DEFAULT '', _adjusts_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.change_orders%ROWTYPE;
BEGIN
  IF NOT public.can_manage_change_orders() THEN RAISE EXCEPTION 'Project estimating or finance permission is required.'; END IF;
  PERFORM public.validate_change_order_amounts(_amount, _cost_impact);
  IF btrim(COALESCE(_description, '')) = '' THEN RAISE EXCEPTION 'Describe the work being added or removed.'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _id FOR UPDATE;
  IF FOUND THEN
    IF c.project_id <> _project_id THEN RAISE EXCEPTION 'This change order belongs to another project.'; END IF;
    IF _expected_revision IS NULL THEN
      IF c.created_by = auth.uid() AND c.revision = 0 AND c.status = 'DRAFT' AND c.description = btrim(_description) AND c.amount = _amount AND c.cost_impact = _cost_impact AND c.cost_notes = btrim(COALESCE(_cost_notes,'')) AND c.adjusts_change_order_id IS NOT DISTINCT FROM _adjusts_id THEN RETURN c.id; END IF;
      RAISE EXCEPTION 'This draft request already exists. Refresh the project.';
    END IF;
    IF c.revision <> _expected_revision THEN RAISE EXCEPTION 'This change order changed. Refresh and review the latest record.' USING ERRCODE = '40001'; END IF;
    IF c.status <> 'DRAFT' THEN RAISE EXCEPTION 'Only drafts can be edited.'; END IF;
    IF c.adjusts_change_order_id IS DISTINCT FROM _adjusts_id THEN RAISE EXCEPTION 'The adjustment source cannot change.'; END IF;
    UPDATE public.change_orders SET description = btrim(_description), amount = _amount, cost_impact = _cost_impact,
      cost_notes = btrim(COALESCE(_cost_notes,'')) WHERE id = c.id;
  ELSE
    IF _expected_revision IS NOT NULL THEN RAISE EXCEPTION 'The draft no longer exists. Refresh the project.'; END IF;
    IF _adjusts_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.change_orders WHERE id = _adjusts_id AND project_id = _project_id AND status = 'APPROVED') THEN RAISE EXCEPTION 'Adjustments must reference an approved change from this project.'; END IF;
    INSERT INTO public.change_orders(id, project_id, code, description, amount, cost_impact, cost_notes, status, created_by, adjusts_change_order_id)
    VALUES(_id, _project_id, 'CO-' || upper(substr(replace(_id::text,'-',''),1,12)), btrim(_description), _amount, _cost_impact, btrim(COALESCE(_cost_notes,'')), 'DRAFT', auth.uid(), _adjusts_id);
  END IF;
  RETURN _id;
END; $$;
REVOKE ALL ON FUNCTION public.save_project_change_order(uuid,uuid,integer,text,numeric,numeric,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_project_change_order(uuid,uuid,integer,text,numeric,numeric,text,uuid) TO authenticated;

CREATE FUNCTION public.preview_change_order_approval(_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.change_orders%ROWTYPE; p public.projects%ROWTYPE; review jsonb;
BEGIN
  IF NOT public.can_manage_change_orders() THEN RAISE EXCEPTION 'Project estimating or finance permission is required.'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _id;
  IF NOT FOUND OR c.status NOT IN ('DRAFT','SENT') THEN RAISE EXCEPTION 'Choose a draft or sent change order to review.'; END IF;
  SELECT * INTO p FROM public.projects WHERE id = c.project_id;
  IF p.status IN ('COMPLETE','CANCELLED') THEN RAISE EXCEPTION 'This project is closed. Reopen it before changing its budget.'; END IF;
  PERFORM public.validate_change_order_amounts(c.amount, c.cost_impact);
  IF btrim(COALESCE(c.description,'')) = '' THEN RAISE EXCEPTION 'Edit the draft and describe this change first.'; END IF;
  review := jsonb_build_object('change_order', to_jsonb(c), 'project', to_jsonb(p),
    'approved_changes', (SELECT COALESCE(jsonb_agg(to_jsonb(co) ORDER BY co.id),'[]') FROM public.change_orders co WHERE co.project_id = p.id AND co.status = 'APPROVED'));
  RETURN review || jsonb_build_object('review_token', md5(review::text));
END; $$;
REVOKE ALL ON FUNCTION public.preview_change_order_approval(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_change_order_approval(uuid) TO authenticated;

CREATE FUNCTION public.transition_project_change_order(_id uuid, _expected_revision integer, _status text,
  _review_token text DEFAULT NULL, _approval_reference text DEFAULT NULL, _approved_on date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.change_orders%ROWTYPE; p public.projects%ROWTYPE; review jsonb;
BEGIN
  IF NOT public.can_manage_change_orders() THEN RAISE EXCEPTION 'Project estimating or finance permission is required.'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change order not found.'; END IF;
  IF c.status = _status AND c.revision = _expected_revision + 1 AND
    (_status <> 'APPROVED' OR (c.approval_review_token = _review_token AND c.approval_reference = btrim(COALESCE(_approval_reference,'')) AND c.approved_on = _approved_on)) THEN RETURN c.id; END IF;
  IF _expected_revision IS NULL OR c.revision <> _expected_revision THEN RAISE EXCEPTION 'This change order changed. Refresh and review the latest record.' USING ERRCODE = '40001'; END IF;
  SELECT * INTO p FROM public.projects WHERE id = c.project_id FOR UPDATE;
  IF _status = 'APPROVED' THEN
    review := public.preview_change_order_approval(c.id);
    IF _review_token IS DISTINCT FROM review->>'review_token' THEN RAISE EXCEPTION 'The project budget changed. Refresh the approval review before confirming.' USING ERRCODE = '40001'; END IF;
    IF p.contract_value + c.amount + (SELECT COALESCE(sum(amount),0) FROM public.change_orders WHERE project_id = p.id AND status = 'APPROVED') < 0 OR
      p.estimated_cost + c.cost_impact + (SELECT COALESCE(sum(cost_impact),0) FROM public.change_orders WHERE project_id = p.id AND status = 'APPROVED') < 0 THEN
      RAISE EXCEPTION 'This change would reduce the current contract or known cost budget below zero.';
    END IF;
    UPDATE public.change_orders SET status = _status, approved_at = clock_timestamp(), approved_on = _approved_on,
      approved_by = auth.uid(), approval_reference = btrim(COALESCE(_approval_reference,'')), approval_review_token = _review_token WHERE id = c.id;
  ELSE
    IF _status NOT IN ('DRAFT','SENT','DECLINED','VOID') OR _status IS NULL THEN RAISE EXCEPTION 'Choose a supported change order status.'; END IF;
    UPDATE public.change_orders SET status = _status WHERE id = c.id;
  END IF;
  RETURN c.id;
END; $$;
REVOKE ALL ON FUNCTION public.transition_project_change_order(uuid,integer,text,text,text,date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_project_change_order(uuid,integer,text,text,text,date) TO authenticated;

CREATE FUNCTION public.record_earlier_change_order_cost(_id uuid, _expected_revision integer, _cost_impact numeric, _cost_notes text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c public.change_orders%ROWTYPE; p public.projects%ROWTYPE;
BEGIN
  IF NOT public.can_manage_change_orders() THEN RAISE EXCEPTION 'Project estimating or finance permission is required.'; END IF;
  PERFORM public.validate_change_order_amounts(0, _cost_impact);
  IF btrim(COALESCE(_cost_notes,'')) = '' THEN RAISE EXCEPTION 'Record the basis for this earlier cost change.'; END IF;
  SELECT * INTO c FROM public.change_orders WHERE id = _id FOR UPDATE;
  IF NOT FOUND OR NOT c.is_legacy OR c.status <> 'APPROVED' THEN RAISE EXCEPTION 'Select an earlier approved change with a missing cost.'; END IF;
  IF c.cost_impact = _cost_impact AND c.cost_notes = btrim(_cost_notes) AND c.revision = _expected_revision + 1 THEN RETURN c.id; END IF;
  IF _expected_revision IS NULL OR c.revision <> _expected_revision THEN RAISE EXCEPTION 'This change order changed. Refresh the latest record.' USING ERRCODE = '40001'; END IF;
  IF c.cost_impact IS NOT NULL THEN RAISE EXCEPTION 'This cost is already recorded. Create an adjustment to change it.'; END IF;
  SELECT * INTO p FROM public.projects WHERE id = c.project_id FOR UPDATE;
  IF p.estimated_cost + _cost_impact + (SELECT COALESCE(sum(cost_impact),0) FROM public.change_orders WHERE project_id = p.id AND status = 'APPROVED') < 0 THEN RAISE EXCEPTION 'This cost change would reduce the known cost budget below zero.'; END IF;
  UPDATE public.change_orders SET cost_impact = _cost_impact, cost_notes = btrim(_cost_notes), cost_recorded_by = auth.uid(), cost_recorded_at = clock_timestamp() WHERE id = c.id;
  RETURN c.id;
END; $$;
REVOKE ALL ON FUNCTION public.record_earlier_change_order_cost(uuid,integer,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_earlier_change_order_cost(uuid,integer,numeric,text) TO authenticated;

-- Budget connection reviews also track changes already approved for this job.
CREATE OR REPLACE FUNCTION public.preview_project_reconciliation(_version_id uuid, _project_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e public.estimates%ROWTYPE; v public.estimate_versions%ROWTYPE;
  p public.projects%ROWTYPE; review jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.can_write('estimating') AND public.can_write('projects'), false) THEN
    RAISE EXCEPTION 'Estimating and project write permissions are required.';
  END IF;
  SELECT * INTO v FROM public.estimate_versions WHERE id = _version_id;
  IF NOT FOUND OR v.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'Accept the estimate before connecting its project budget.'; END IF;
  SELECT * INTO e FROM public.estimates WHERE id = v.estimate_id;
  IF e.is_archived THEN RAISE EXCEPTION 'Restore the estimate before connecting it.'; END IF;
  SELECT * INTO p FROM public.projects WHERE id = _project_id;
  IF NOT FOUND OR p.status IN ('COMPLETE','CANCELLED') THEN RAISE EXCEPTION 'Select an open project. Reopen a completed job before connecting a budget.'; END IF;
  IF NOT COALESCE((e.opportunity_id IS NOT NULL AND p.opportunity_id = e.opportunity_id) OR
    (e.opportunity_id IS NULL AND e.property_id IS NOT NULL AND p.property_id = e.property_id), false) THEN
    RAISE EXCEPTION 'The project must belong to the same opportunity or property.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_original_budgets b WHERE b.project_id = p.id OR b.estimate_id = e.id) THEN
    RAISE EXCEPTION 'An original budget is already connected. Open the awarded project.';
  END IF;
  review := jsonb_build_object('project', to_jsonb(p), 'estimate', to_jsonb(e), 'version', to_jsonb(v),
    'approved_changes', (SELECT COALESCE(jsonb_agg(to_jsonb(co) ORDER BY co.id), '[]') FROM public.change_orders co WHERE co.project_id = p.id AND co.status = 'APPROVED'),
    'materials', (SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.id), '[]') FROM public.project_materials m WHERE m.project_id = p.id),
    'lines', (SELECT COALESCE(jsonb_agg(to_jsonb(l) || jsonb_build_object('scope_name', s.name,
        'quantity_required', l.quantity * (1 + l.waste_factor)) ORDER BY s.sort_order, s.id, l.sort_order, l.id), '[]')
      FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id
      WHERE s.version_id = v.id AND l.line_type = 'MATERIAL' AND
        (s.commercial_class = 'BASE' OR (s.commercial_class IN ('OPTIONAL','ALTERNATE') AND s.is_selected))));
  RETURN review || jsonb_build_object('review_token', md5(review::text));
END; $$;
REVOKE ALL ON FUNCTION public.preview_project_reconciliation(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_project_reconciliation(uuid, uuid) TO authenticated;


CREATE FUNCTION public.guard_project_current_budget() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.contract_value IS DISTINCT FROM OLD.contract_value OR NEW.estimated_cost IS DISTINCT FROM OLD.estimated_cost THEN
    IF NEW.contract_value + (SELECT COALESCE(sum(amount),0) FROM public.change_orders WHERE project_id = NEW.id AND status = 'APPROVED') < 0 OR
      NEW.estimated_cost + (SELECT COALESCE(sum(cost_impact),0) FROM public.change_orders WHERE project_id = NEW.id AND status = 'APPROVED') < 0 THEN
      RAISE EXCEPTION 'The new baseline and approved changes would make the current contract or known cost budget negative.';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER project_current_budget_guard BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.guard_project_current_budget();
