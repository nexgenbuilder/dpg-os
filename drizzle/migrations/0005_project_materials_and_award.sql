-- Project materials replace the warehouse UI. Legacy tables remain untouched.
CREATE TABLE public.project_original_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL UNIQUE REFERENCES public.projects(id),
  estimate_id uuid NOT NULL UNIQUE REFERENCES public.estimates(id),
  version_id uuid NOT NULL UNIQUE REFERENCES public.estimate_versions(id),
  selling_price numeric NOT NULL,
  projected_cost numeric NOT NULL,
  snapshot jsonb NOT NULL,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.project_original_budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "original budgets readable" ON public.project_original_budgets FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.project_original_budgets TO authenticated;
GRANT ALL ON public.project_original_budgets TO service_role;

CREATE TABLE public.project_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id),
  source_kind text NOT NULL DEFAULT 'ADDITIONAL' CHECK (source_kind IN ('ESTIMATE','ADDITIONAL','LEGACY')),
  source_line_id uuid UNIQUE REFERENCES public.estimate_cost_lines(id),
  material_id uuid REFERENCES public.materials(id),
  name text NOT NULL CHECK (btrim(name) <> ''),
  scope_name text,
  unit_code text NOT NULL CHECK (btrim(unit_code) <> ''),
  responsibility text NOT NULL DEFAULT 'DPG' CHECK (responsibility IN ('DPG','SUBCONTRACTOR','CUSTOMER','OTHER')),
  quantity_required numeric NOT NULL DEFAULT 0,
  unit_cost numeric,
  quantity_allocated numeric NOT NULL DEFAULT 0,
  quantity_consumed numeric NOT NULL DEFAULT 0,
  source_snapshot jsonb NOT NULL DEFAULT '{}',
  notes text,
  is_archived boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_materials_project_idx ON public.project_materials(project_id);

-- Aggregate duplicate requirements by item AND unit. Each allocation is carried
-- once, never once per requirement. No unit conversions or historical rate guesses.
WITH requirements AS (
  SELECT r.project_id, r.item_id, r.unit,
    CASE WHEN r.item_id IS NULL THEN r.material_name ELSE '' END AS name_key,
    min(r.material_name) AS name, sum(r.quantity_required) AS required,
    jsonb_agg(to_jsonb(r) ORDER BY r.id) AS records
  FROM public.project_material_requirements r
  GROUP BY r.project_id, r.item_id, r.unit,
    CASE WHEN r.item_id IS NULL THEN r.material_name ELSE '' END
), allocations AS (
  SELECT a.project_id, a.item_id, i.unit, i.name,
    sum(a.quantity_allocated) AS allocated, sum(a.quantity_consumed) AS consumed,
    jsonb_agg(to_jsonb(a) ORDER BY a.id) AS records
  FROM public.project_inventory_allocations a JOIN public.inventory_items i ON i.id = a.item_id
  GROUP BY a.project_id, a.item_id, i.unit, i.name
)
INSERT INTO public.project_materials
  (project_id, source_kind, name, unit_code, quantity_required, quantity_allocated, quantity_consumed, source_snapshot)
SELECT COALESCE(r.project_id, a.project_id), 'LEGACY', COALESCE(r.name, a.name), COALESCE(r.unit, a.unit),
  COALESCE(r.required, 0), COALESCE(a.allocated, 0), COALESCE(a.consumed, 0),
  jsonb_build_object('requirements', COALESCE(r.records, '[]'), 'allocations', COALESCE(a.records, '[]'))
FROM requirements r FULL JOIN allocations a
  ON a.project_id = r.project_id AND a.item_id = r.item_id AND a.unit = r.unit;

-- Preserve any invalid historical values for review; new writes must be valid.
ALTER TABLE public.project_materials ADD CONSTRAINT project_material_quantities_valid CHECK (
  quantity_required >= 0 AND quantity_required < 'Infinity'::numeric AND
  quantity_allocated >= 0 AND quantity_allocated < 'Infinity'::numeric AND
  quantity_consumed >= 0 AND quantity_consumed <= quantity_allocated AND
  (unit_cost IS NULL OR (unit_cost >= 0 AND unit_cost < 'Infinity'::numeric))
) NOT VALID;
ALTER TABLE public.project_materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project materials readable" ON public.project_materials FOR SELECT TO authenticated USING (true);
CREATE POLICY "additional project materials insert" ON public.project_materials FOR INSERT TO authenticated
  WITH CHECK (public.can_write('projects') AND source_kind = 'ADDITIONAL' AND source_line_id IS NULL
    AND source_snapshot = '{}'::jsonb AND NOT is_archived AND revision = 0);
CREATE POLICY "project material progress update" ON public.project_materials FOR UPDATE TO authenticated
  USING (public.can_write('projects')) WITH CHECK (public.can_write('projects'));
GRANT SELECT, INSERT, UPDATE ON public.project_materials TO authenticated;
GRANT ALL ON public.project_materials TO service_role;

CREATE FUNCTION public.guard_original_project_budget() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  RAISE EXCEPTION 'The original project budget is permanently locked. Record changes separately.';
END; $$;
CREATE TRIGGER original_project_budget_locked BEFORE UPDATE OR DELETE ON public.project_original_budgets
FOR EACH ROW EXECUTE FUNCTION public.guard_original_project_budget();

CREATE FUNCTION public.guard_project_baseline() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.project_original_budgets WHERE project_id = OLD.id)
    AND (NEW.contract_value IS DISTINCT FROM OLD.contract_value OR NEW.estimated_cost IS DISTINCT FROM OLD.estimated_cost) THEN
    RAISE EXCEPTION 'The original contract and cost budget are locked. Use change orders for changes.';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER project_baseline_locked BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.guard_project_baseline();

CREATE FUNCTION public.guard_project_material() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE project_state text;
BEGIN
  -- Serialize progress with completion and award, and prevent moving rows.
  SELECT status::text INTO project_state FROM public.projects WHERE id = NEW.project_id FOR UPDATE;
  IF project_state IN ('COMPLETE','CANCELLED') THEN
    RAISE EXCEPTION 'This project is closed. Reopen it before updating materials.';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF (to_jsonb(NEW) - ARRAY['quantity_allocated','quantity_consumed','notes','is_archived','revision','updated_at'])
      IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['quantity_allocated','quantity_consumed','notes','is_archived','revision','updated_at']) THEN
      RAISE EXCEPTION 'Captured material planning and rates cannot change. Add an additional material instead.';
    END IF;
    IF NEW.is_archived IS DISTINCT FROM OLD.is_archived AND
      (OLD.source_kind <> 'ADDITIONAL' OR (NEW.is_archived AND (NEW.quantity_allocated <> 0 OR NEW.quantity_consumed <> 0))) THEN
      RAISE EXCEPTION 'Only unused additional materials can be archived.';
    END IF;
    IF NEW.is_archived AND (NEW.quantity_allocated <> 0 OR NEW.quantity_consumed <> 0) THEN
      RAISE EXCEPTION 'Restore this material before updating progress.';
    END IF;
    NEW.revision := OLD.revision + 1;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END; $$;
CREATE TRIGGER project_material_guard BEFORE INSERT OR UPDATE ON public.project_materials
FOR EACH ROW EXECUTE FUNCTION public.guard_project_material();
CREATE FUNCTION public.audit_project_tracking() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE job_id uuid; event_title text;
BEGIN
  IF TG_TABLE_NAME = 'projects' THEN
    IF NEW.status IS NOT DISTINCT FROM OLD.status AND NEW.progress IS NOT DISTINCT FROM OLD.progress THEN RETURN NEW; END IF;
    job_id := NEW.id;
    event_title := 'Project status: ' || NEW.status || ' · ' || NEW.progress || '%';
  ELSE
    job_id := NEW.project_id;
    event_title := CASE WHEN TG_OP = 'INSERT' THEN 'Material added: ' ELSE 'Material updated: ' END || NEW.name;
  END IF;
  INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, previous_value, new_value)
  VALUES (auth.uid(), 'PROJECT_TRACKING_' || TG_OP, TG_TABLE_NAME, NEW.id, event_title,
    CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD)::text END, to_jsonb(NEW)::text);
  -- One project activity for updates; avoid flooding the feed during award.
  IF TG_OP = 'UPDATE' THEN
    INSERT INTO public.activities (related_type, related_id, activity_type, title, actor_id)
    VALUES ('project', job_id, 'PROJECT_UPDATED', event_title, auth.uid());
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER project_material_audit AFTER INSERT OR UPDATE ON public.project_materials
FOR EACH ROW EXECUTE FUNCTION public.audit_project_tracking();
CREATE TRIGGER project_status_audit AFTER UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.audit_project_tracking();

-- Only this checked transaction can create an original budget or estimate rows.
-- Direct client writes to the budget table have no grants or insert policy.
CREATE FUNCTION public.award_estimate_project(_version_id uuid, _project_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  e public.estimates%ROWTYPE; v public.estimate_versions%ROWTYPE;
  o public.opportunities%ROWTYPE; property public.properties%ROWTYPE;
  target public.projects%ROWTYPE; previous_project jsonb;
  awarded_project_id uuid; existing_version uuid; source jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.can_write('estimating') AND public.can_write('projects'), false) THEN
    RAISE EXCEPTION 'Estimating and project write permissions are required.';
  END IF;
  SELECT * INTO e FROM public.estimates WHERE id = (SELECT estimate_id FROM public.estimate_versions WHERE id = _version_id) FOR UPDATE;
  SELECT * INTO v FROM public.estimate_versions WHERE id = _version_id FOR UPDATE;
  IF NOT FOUND OR v.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'Accept the estimate before creating its project budget.'; END IF;
  SELECT b.project_id, b.version_id INTO awarded_project_id, existing_version FROM public.project_original_budgets b WHERE b.estimate_id = e.id;
  IF FOUND THEN
    IF existing_version <> v.id OR (_project_id IS NOT NULL AND _project_id <> awarded_project_id) THEN
      RAISE EXCEPTION 'This estimate already has an original project budget.';
    END IF;
    RETURN awarded_project_id;
  END IF;
  IF e.is_archived THEN RAISE EXCEPTION 'Restore the estimate before creating a project.'; END IF;
  -- Serialize awards of different estimates for the same opportunity/property.
  IF e.opportunity_id IS NOT NULL THEN
    SELECT * INTO o FROM public.opportunities WHERE id = e.opportunity_id FOR UPDATE;
  END IF;
  IF e.property_id IS NOT NULL THEN
    SELECT * INTO property FROM public.properties WHERE id = e.property_id FOR UPDATE;
  END IF;
  IF _project_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.projects p WHERE p.status <> 'CANCELLED' AND
      ((e.opportunity_id IS NOT NULL AND p.opportunity_id = e.opportunity_id) OR
       (e.opportunity_id IS NULL AND e.property_id IS NOT NULL AND p.property_id = e.property_id AND p.status <> 'COMPLETE'))) THEN
      RAISE EXCEPTION 'A related project already exists. Select that project to avoid creating a duplicate.';
    END IF;
    awarded_project_id := gen_random_uuid();
    INSERT INTO public.projects (id, project_code, name, opportunity_id, contact_id, company_id, property_id,
      relationship_id, lead_source, sales_rep_id, property_address, city, description,
      contract_value, estimated_cost, status, current_phase)
    VALUES (awarded_project_id, 'PR-' || upper(substr(replace(awarded_project_id::text, '-', ''), 1, 12)), e.name,
      e.opportunity_id, e.contact_id, e.company_id, e.property_id, o.relationship_id, o.lead_source, o.assigned_to,
      COALESCE(property.address, o.property_address), COALESCE(property.city, o.city), e.description,
      v.selling_price, v.projected_cost, 'PRECONSTRUCTION', 'Preconstruction');
  ELSE
    SELECT * INTO target FROM public.projects WHERE id = _project_id FOR UPDATE;
    IF NOT FOUND OR target.status IN ('COMPLETE','CANCELLED') THEN RAISE EXCEPTION 'Select an open project.'; END IF;
    IF NOT ((e.opportunity_id IS NOT NULL AND target.opportunity_id = e.opportunity_id) OR
      (e.opportunity_id IS NULL AND e.property_id IS NOT NULL AND target.property_id = e.property_id)) THEN
      RAISE EXCEPTION 'The project must belong to the same opportunity or property.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.project_original_budgets WHERE project_id = target.id) THEN
      RAISE EXCEPTION 'This project already has an original budget.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.project_materials WHERE project_id = target.id) THEN
      RAISE EXCEPTION 'This project already tracks materials. Reconcile its existing plan before attaching an estimate.';
    END IF;
    previous_project := to_jsonb(target);
    awarded_project_id := target.id;
    UPDATE public.projects SET contract_value = v.selling_price, estimated_cost = v.projected_cost WHERE id = awarded_project_id;
  END IF;
  source := jsonb_build_object('estimate', to_jsonb(e), 'version', to_jsonb(v), 'previous_project', previous_project,
    'scopes', (SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.sort_order, s.id), '[]') FROM public.estimate_scopes s WHERE s.version_id = v.id),
    'lines', (SELECT COALESCE(jsonb_agg(to_jsonb(l) ORDER BY l.sort_order, l.id), '[]') FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id WHERE s.version_id = v.id),
    'factors', (SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.sort_order, f.id), '[]') FROM public.estimate_factor_applications f WHERE f.version_id = v.id));
  INSERT INTO public.project_original_budgets (project_id, estimate_id, version_id, selling_price, projected_cost, snapshot, created_by)
  VALUES (awarded_project_id, e.id, v.id, v.selling_price, v.projected_cost, source, auth.uid());
  INSERT INTO public.project_materials (project_id, source_kind, source_line_id, material_id, name, scope_name,
    unit_code, responsibility, quantity_required, unit_cost, source_snapshot, created_by)
  SELECT awarded_project_id, 'ESTIMATE', l.id, l.material_id, l.description, s.name, l.unit_code, l.responsibility,
    l.quantity * (1 + l.waste_factor), l.unit_cost,
    jsonb_build_object('line', to_jsonb(l), 'scope', to_jsonb(s)), auth.uid()
  FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id
  WHERE s.version_id = v.id AND l.line_type = 'MATERIAL' AND
    (s.commercial_class = 'BASE' OR (s.commercial_class IN ('OPTIONAL','ALTERNATE') AND s.is_selected));
  INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, new_value)
  VALUES (auth.uid(), 'ESTIMATE_AWARDED', 'project', awarded_project_id, e.name, source::text);
  INSERT INTO public.activities (related_type, related_id, activity_type, title, actor_id)
  VALUES ('project', awarded_project_id, 'PROJECT_CREATED', 'Original budget created from ' || e.estimate_code || ' v' || v.version_number, auth.uid());
  RETURN awarded_project_id;
END; $$;
REVOKE ALL ON FUNCTION public.award_estimate_project(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.award_estimate_project(uuid, uuid) TO authenticated;

-- Old clients may read history but may no longer create warehouse allocations.
CREATE FUNCTION public.retired_warehouse_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Warehouse tracking is retired. Update materials inside the project.'; END; $$;
CREATE TRIGGER retired_project_requirements BEFORE INSERT OR UPDATE OR DELETE ON public.project_material_requirements
FOR EACH ROW EXECUTE FUNCTION public.retired_warehouse_write();
CREATE TRIGGER retired_project_allocations BEFORE INSERT OR UPDATE OR DELETE ON public.project_inventory_allocations
FOR EACH ROW EXECUTE FUNCTION public.retired_warehouse_write();
