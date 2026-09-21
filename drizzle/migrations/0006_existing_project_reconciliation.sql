-- Connect accepted estimates to existing material plans without losing progress.
-- Earlier migrations and captured financial/planning fields stay unchanged.
ALTER TABLE public.project_materials ADD COLUMN reconciled_to_id uuid REFERENCES public.project_materials(id);
CREATE INDEX project_materials_reconciled_idx ON public.project_materials(reconciled_to_id) WHERE reconciled_to_id IS NOT NULL;

CREATE TABLE public.project_material_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL UNIQUE REFERENCES public.projects(id),
  budget_id uuid NOT NULL UNIQUE REFERENCES public.project_original_budgets(id),
  version_id uuid NOT NULL REFERENCES public.estimate_versions(id),
  review_token text NOT NULL,
  decisions jsonb NOT NULL,
  previous_materials jsonb NOT NULL,
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.project_material_reconciliations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "material reconciliation readable" ON public.project_material_reconciliations
  FOR SELECT TO authenticated USING (true);
GRANT SELECT ON public.project_material_reconciliations TO authenticated;
GRANT ALL ON public.project_material_reconciliations TO service_role;
CREATE TRIGGER material_reconciliation_locked BEFORE UPDATE OR DELETE ON public.project_material_reconciliations
FOR EACH ROW EXECUTE FUNCTION public.guard_original_project_budget();

-- Aliases only; no numeric conversion and no inference between area/length/weight.
CREATE FUNCTION public.project_material_unit_key(_unit text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE upper(btrim(_unit))
    WHEN 'SQ FT' THEN 'SQFT' WHEN 'SQ. FT.' THEN 'SQFT' WHEN 'SF' THEN 'SQFT'
    WHEN 'EA' THEN 'UNIT' WHEN 'EACH' THEN 'UNIT'
    WHEN 'LF' THEN 'LNFT' WHEN 'LIN FT' THEN 'LNFT'
    WHEN 'CY' THEN 'CUYD' WHEN 'CU YD' THEN 'CUYD'
    ELSE upper(btrim(_unit)) END;
$$;

DROP POLICY "additional project materials insert" ON public.project_materials;
CREATE POLICY "additional project materials insert" ON public.project_materials FOR INSERT TO authenticated
  WITH CHECK (public.can_write('projects') AND source_kind = 'ADDITIONAL' AND source_line_id IS NULL
    AND source_snapshot = '{}'::jsonb AND NOT is_archived AND revision = 0 AND reconciled_to_id IS NULL);

CREATE OR REPLACE FUNCTION public.guard_project_material() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE project_state text;
BEGIN
  SELECT status::text INTO project_state FROM public.projects WHERE id = NEW.project_id FOR UPDATE;
  IF project_state IN ('COMPLETE','CANCELLED') THEN
    RAISE EXCEPTION 'This project is closed. Reopen it before updating materials.';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.reconciled_to_id IS NOT NULL THEN
    RAISE EXCEPTION 'A new material cannot be an earlier reconciliation record.';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.reconciled_to_id IS NOT NULL THEN
      RAISE EXCEPTION 'This earlier material record is locked. Open the current material to update progress.';
    END IF;
    IF NEW.reconciled_to_id IS DISTINCT FROM OLD.reconciled_to_id THEN
      -- Only a decision already written by the checked transaction can retire a
      -- source row. A client-set flag or arbitrary target cannot bypass history.
      IF NEW.reconciled_to_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.project_material_reconciliations r
        CROSS JOIN LATERAL jsonb_array_elements(r.decisions) d
        JOIN public.project_materials target ON target.id = NEW.reconciled_to_id
        WHERE r.project_id = OLD.project_id AND d->>'action' = 'MATCH'
          AND (d->>'material_id')::uuid = OLD.id
          AND (d->>'estimate_line_id')::uuid = target.source_line_id
          AND target.project_id = OLD.project_id AND target.source_kind = 'ESTIMATE'
      ) THEN RAISE EXCEPTION 'Use the reviewed reconciliation to connect material records.'; END IF;
      IF (to_jsonb(NEW) - ARRAY['reconciled_to_id','revision','updated_at']) IS DISTINCT FROM
         (to_jsonb(OLD) - ARRAY['reconciled_to_id','revision','updated_at']) THEN
        RAISE EXCEPTION 'An earlier material record must retain its original quantities, notes and rates.';
      END IF;
    END IF;
    IF (to_jsonb(NEW) - ARRAY['quantity_allocated','quantity_consumed','notes','is_archived','revision','updated_at','reconciled_to_id'])
      IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['quantity_allocated','quantity_consumed','notes','is_archived','revision','updated_at','reconciled_to_id']) THEN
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

-- A coherent preview plus a state token. Confirmation rebuilds this after taking
-- write locks; stale header/material/scope/estimate choices cannot be applied.
CREATE FUNCTION public.preview_project_reconciliation(_version_id uuid, _project_id uuid)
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

CREATE FUNCTION public.reconcile_estimate_project(_version_id uuid, _project_id uuid,
  _review_token text, _decisions jsonb, _notes text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e public.estimates%ROWTYPE; v public.estimate_versions%ROWTYPE;
  p public.projects%ROWTYPE; prior public.project_material_reconciliations%ROWTYPE;
  review jsonb; source jsonb; decisions jsonb; decision jsonb; existing_material public.project_materials%ROWTYPE;
  accepted_line public.estimate_cost_lines%ROWTYPE; accepted_scope public.estimate_scopes%ROWTYPE;
  budget_id uuid; active_count integer; accepted_material_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.can_write('estimating') AND public.can_write('projects'), false) THEN
    RAISE EXCEPTION 'Estimating and project write permissions are required.';
  END IF;
  IF _decisions IS NULL OR jsonb_typeof(_decisions) <> 'array' THEN RAISE EXCEPTION 'Review every current material before confirming.'; END IF;
  SELECT COALESCE(jsonb_agg(d ORDER BY d->>'material_id'), '[]') INTO decisions FROM jsonb_array_elements(_decisions) d;
  SELECT * INTO e FROM public.estimates WHERE id = (SELECT estimate_id FROM public.estimate_versions WHERE id = _version_id) FOR UPDATE;
  SELECT * INTO v FROM public.estimate_versions WHERE id = _version_id FOR UPDATE;
  IF NOT FOUND OR v.status <> 'ACCEPTED' THEN RAISE EXCEPTION 'Accept the estimate before connecting its project budget.'; END IF;
  SELECT * INTO prior FROM public.project_material_reconciliations WHERE project_id = _project_id;
  IF FOUND THEN
    IF prior.version_id = v.id AND prior.review_token = _review_token AND prior.decisions = decisions AND prior.notes = btrim(COALESCE(_notes, '')) THEN
      RETURN prior.project_id;
    END IF;
    RAISE EXCEPTION 'This project already has a completed reconciliation. Open the current project.';
  END IF;
  IF e.opportunity_id IS NOT NULL THEN PERFORM 1 FROM public.opportunities WHERE id = e.opportunity_id FOR UPDATE; END IF;
  IF e.property_id IS NOT NULL THEN PERFORM 1 FROM public.properties WHERE id = e.property_id FOR UPDATE; END IF;
  -- Lock material rows before the parent, matching the progress-update trigger's
  -- row→project order. Parent locking also serializes inserts and completion.
  PERFORM 1 FROM public.project_materials WHERE project_id = _project_id ORDER BY id FOR UPDATE;
  SELECT * INTO p FROM public.projects WHERE id = _project_id FOR UPDATE;
  review := public.preview_project_reconciliation(v.id, _project_id);
  IF _review_token IS DISTINCT FROM review->>'review_token' THEN
    RAISE EXCEPTION 'The project or material plan changed. Refresh the review and confirm the latest values.' USING ERRCODE = '40001';
  END IF;
  SELECT count(*) INTO active_count FROM public.project_materials WHERE project_id = p.id AND NOT is_archived AND reconciled_to_id IS NULL;
  IF jsonb_array_length(decisions) <> active_count OR
    (SELECT count(DISTINCT d->>'material_id') FROM jsonb_array_elements(decisions) d) <> active_count THEN
    RAISE EXCEPTION 'Each current material needs exactly one decision.';
  END IF;
  FOR decision IN SELECT value FROM jsonb_array_elements(decisions) LOOP
    IF jsonb_typeof(decision) <> 'object' OR
      NOT COALESCE(decision->>'action' IN ('MATCH','KEEP'), false) OR
      EXISTS (SELECT 1 FROM jsonb_object_keys(decision) k WHERE k NOT IN ('material_id','action','estimate_line_id')) THEN
      RAISE EXCEPTION 'Invalid material review decision.';
    END IF;
    SELECT * INTO existing_material FROM public.project_materials WHERE id = (decision->>'material_id')::uuid
      AND project_id = p.id AND NOT is_archived AND reconciled_to_id IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Only current materials from this project can be reconciled.'; END IF;
    IF decision->>'action' = 'KEEP' THEN
      IF decision->>'estimate_line_id' IS NOT NULL THEN RAISE EXCEPTION 'A kept material cannot also be matched.'; END IF;
      CONTINUE;
    END IF;
    SELECT * INTO accepted_line FROM public.estimate_cost_lines WHERE id = (decision->>'estimate_line_id')::uuid;
    IF NOT FOUND OR accepted_line.line_type <> 'MATERIAL' THEN RAISE EXCEPTION 'Choose a material in the accepted estimate.'; END IF;
    SELECT * INTO accepted_scope FROM public.estimate_scopes WHERE id = accepted_line.scope_id;
    IF accepted_scope.version_id <> v.id OR NOT (accepted_scope.commercial_class = 'BASE' OR
      (accepted_scope.commercial_class IN ('OPTIONAL','ALTERNATE') AND accepted_scope.is_selected)) THEN
      RAISE EXCEPTION 'Only included materials from this accepted version can be matched.';
    END IF;
    IF public.project_material_unit_key(existing_material.unit_code) <> public.project_material_unit_key(accepted_line.unit_code)
      OR existing_material.responsibility <> accepted_line.responsibility OR
      (existing_material.material_id IS NOT NULL AND accepted_line.material_id IS NOT NULL AND existing_material.material_id <> accepted_line.material_id) THEN
      RAISE EXCEPTION 'Matched materials must use equivalent units, the same responsibility and compatible catalog records.';
    END IF;
    IF existing_material.source_kind = 'ESTIMATE' OR
      NOT (existing_material.quantity_required >= 0 AND existing_material.quantity_required < 'Infinity'::numeric AND
        existing_material.quantity_allocated >= 0 AND existing_material.quantity_allocated < 'Infinity'::numeric AND
        existing_material.quantity_consumed >= 0 AND existing_material.quantity_consumed <= existing_material.quantity_allocated) THEN
      RAISE EXCEPTION 'Resolve invalid earlier quantities before matching this material.';
    END IF;
  END LOOP;

  -- Freeze the accepted document and the complete earlier plan in the same transaction.
  source := jsonb_build_object('estimate', to_jsonb(e), 'version', to_jsonb(v), 'previous_project', to_jsonb(p),
    'scopes', (SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.sort_order, s.id), '[]') FROM public.estimate_scopes s WHERE s.version_id = v.id),
    'lines', (SELECT COALESCE(jsonb_agg(to_jsonb(l) ORDER BY l.sort_order, l.id), '[]') FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id WHERE s.version_id = v.id),
    'factors', (SELECT COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.sort_order, f.id), '[]') FROM public.estimate_factor_applications f WHERE f.version_id = v.id),
    'reconciliation', jsonb_build_object('previous_materials', review->'materials', 'decisions', decisions, 'notes', btrim(COALESCE(_notes, ''))));
  UPDATE public.projects SET contract_value = v.selling_price, estimated_cost = v.projected_cost WHERE id = p.id;
  INSERT INTO public.project_original_budgets (project_id, estimate_id, version_id, selling_price, projected_cost, snapshot, created_by)
  VALUES (p.id, e.id, v.id, v.selling_price, v.projected_cost, source, auth.uid()) RETURNING id INTO budget_id;
  INSERT INTO public.project_materials (project_id, source_kind, source_line_id, material_id, name, scope_name,
    unit_code, responsibility, quantity_required, unit_cost, quantity_allocated, quantity_consumed, source_snapshot, created_by)
  SELECT p.id, 'ESTIMATE', l.id, l.material_id, l.description, s.name, l.unit_code, l.responsibility,
    l.quantity * (1 + l.waste_factor), l.unit_cost, COALESCE(carried.allocated, 0), COALESCE(carried.used, 0),
    jsonb_build_object('line', to_jsonb(l), 'scope', to_jsonb(s), 'carried_materials', COALESCE(carried.records, '[]')), auth.uid()
  FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id = l.scope_id
  LEFT JOIN LATERAL (
    SELECT sum(m.quantity_allocated) AS allocated, sum(m.quantity_consumed) AS used, jsonb_agg(to_jsonb(m) ORDER BY m.id) AS records
    FROM jsonb_array_elements(decisions) d JOIN public.project_materials m ON m.id = (d->>'material_id')::uuid
    WHERE d->>'action' = 'MATCH' AND (d->>'estimate_line_id')::uuid = l.id
  ) carried ON true
  WHERE s.version_id = v.id AND l.line_type = 'MATERIAL' AND
    (s.commercial_class = 'BASE' OR (s.commercial_class IN ('OPTIONAL','ALTERNATE') AND s.is_selected));
  INSERT INTO public.project_material_reconciliations (project_id, budget_id, version_id, review_token, decisions, previous_materials, notes, created_by)
  VALUES (p.id, budget_id, v.id, _review_token, decisions, review->'materials', btrim(COALESCE(_notes, '')), auth.uid());
  FOR decision IN SELECT value FROM jsonb_array_elements(decisions) WHERE value->>'action' = 'MATCH' LOOP
    SELECT id INTO accepted_material_id FROM public.project_materials WHERE project_id = p.id AND source_line_id = (decision->>'estimate_line_id')::uuid;
    UPDATE public.project_materials SET reconciled_to_id = accepted_material_id WHERE id = (decision->>'material_id')::uuid;
  END LOOP;
  INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, previous_value, new_value)
  VALUES (auth.uid(), 'PROJECT_MATERIALS_RECONCILED', 'project', p.id, e.name, (review->'materials')::text, source::text);
  INSERT INTO public.activities (related_type, related_id, activity_type, title, actor_id)
  VALUES ('project', p.id, 'PROJECT_UPDATED', 'Accepted budget connected; earlier material progress reconciled', auth.uid());
  RETURN p.id;
END; $$;
REVOKE ALL ON FUNCTION public.reconcile_estimate_project(uuid, uuid, text, jsonb, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reconcile_estimate_project(uuid, uuid, text, jsonb, text) TO authenticated;

-- Retain the existing award API; a missing relationship is never a match.
CREATE OR REPLACE FUNCTION public.award_estimate_project(_version_id uuid, _project_id uuid DEFAULT NULL)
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
    IF NOT COALESCE((e.opportunity_id IS NOT NULL AND target.opportunity_id = e.opportunity_id) OR
      (e.opportunity_id IS NULL AND e.property_id IS NOT NULL AND target.property_id = e.property_id), false) THEN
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

