-- Preserve the existing human estimating permission model. Never expose this RPC as an agent tool.
-- Every child write already serializes on the estimate version (migration 0003).
CREATE OR REPLACE FUNCTION public.apply_reviewed_catalog_rate(
  _version_id uuid, _scope_id uuid, _line_id uuid,
  _version_revision timestamptz, _scope_revision timestamptz, _line_revision timestamptz,
  _quote jsonb, _review_state jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  v public.estimate_versions%ROWTYPE;
  s public.estimate_scopes%ROWTYPE;
  l public.estimate_cost_lines%ROWTYPE;
  actual jsonb;
  scope_revisions jsonb;
  line_revisions jsonb;
  factor_state jsonb;
  today date := (now() AT TIME ZONE 'UTC')::date;
  kind text := _quote->>'kind';
  rate_id uuid := (_quote->>'id')::uuid;
BEGIN
  IF actor IS NULL OR NOT COALESCE(public.can_write('estimating'),false) OR
      NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND is_active) THEN
    RAISE EXCEPTION 'Active estimating permission is required.';
  END IF;
  SELECT * INTO v FROM public.estimate_versions WHERE id=_version_id FOR UPDATE;
  IF NOT FOUND OR v.status NOT IN ('DRAFT','IN_REVIEW') OR v.updated_at IS DISTINCT FROM _version_revision THEN
    RAISE EXCEPTION 'Estimate version changed or is locked; review again.';
  END IF;
  SELECT * INTO s FROM public.estimate_scopes WHERE id=_scope_id AND version_id=_version_id FOR UPDATE;
  IF NOT FOUND OR s.commercial_class='EXCLUDED' OR s.updated_at IS DISTINCT FROM _scope_revision THEN
    RAISE EXCEPTION 'Scope changed or is excluded; review again.';
  END IF;
  SELECT * INTO l FROM public.estimate_cost_lines WHERE id=_line_id AND scope_id=_scope_id FOR UPDATE;
  IF NOT FOUND OR l.updated_at IS DISTINCT FROM _line_revision OR l.line_type IS DISTINCT FROM kind OR l.responsibility<>'DPG' THEN
    RAISE EXCEPTION 'Cost line changed; review again.';
  END IF;

  -- Compare the complete saved calculation inputs while the parent is locked.
  SELECT COALESCE(jsonb_object_agg(id::text,updated_at),'{}'::jsonb) INTO scope_revisions
    FROM public.estimate_scopes WHERE version_id=_version_id;
  SELECT COALESCE(jsonb_object_agg(cl.id::text,cl.updated_at),'{}'::jsonb) INTO line_revisions
    FROM public.estimate_cost_lines cl JOIN public.estimate_scopes sc ON sc.id=cl.scope_id WHERE sc.version_id=_version_id;
  SELECT COALESCE(jsonb_object_agg(id::text,jsonb_build_array(scope_id,cost_line_id,name,factor_type,value,calculation_mode,applies_to,sort_order)),'{}'::jsonb)
    INTO factor_state FROM public.estimate_factor_applications WHERE version_id=_version_id;
  IF jsonb_typeof(_review_state->'scopes') IS DISTINCT FROM 'object' OR
     jsonb_typeof(_review_state->'lines') IS DISTINCT FROM 'object' OR
     jsonb_typeof(_review_state->'factors') IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Complete preview required.';
  END IF;
  IF scope_revisions IS DISTINCT FROM (SELECT COALESCE(jsonb_object_agg(key,value::timestamptz),'{}'::jsonb) FROM jsonb_each_text(_review_state->'scopes')) OR
     line_revisions IS DISTINCT FROM (SELECT COALESCE(jsonb_object_agg(key,value::timestamptz),'{}'::jsonb) FROM jsonb_each_text(_review_state->'lines')) OR
     factor_state IS DISTINCT FROM (_review_state->'factors') THEN
    RAISE EXCEPTION 'Estimate calculation inputs changed; review again.';
  END IF;

  -- Lock and re-read the catalog record and its active parent(s). JSON equality
  -- binds the chosen rate, unit, provenance, effective dates and burden to the preview.
  IF kind='MATERIAL' THEN
    SELECT jsonb_build_object('id',r.id,'kind',kind,'entityId',r.material_id,'vendorId',r.vendor_id,'unit',r.unit_code,
      'rate',r.cost_per_unit,'burden',0,'effective',r.effective_date,'expires',r.expiration_date,
      'current',r.is_current,'active',m.is_active AND ve.is_active,'method',NULL)
      INTO actual FROM public.vendor_material_rates r JOIN public.materials m ON m.id=r.material_id
      JOIN public.vendors ve ON ve.id=r.vendor_id WHERE r.id=rate_id FOR SHARE OF r,m,ve;
    IF l.material_id IS NOT NULL AND l.material_id IS DISTINCT FROM (actual->>'entityId')::uuid THEN RAISE EXCEPTION 'Material mismatch.'; END IF;
  ELSIF kind='LABOR' THEN
    SELECT jsonb_build_object('id',r.id,'kind',kind,'entityId',r.labor_class_id,'vendorId',NULL,'unit',r.unit_code,
      'rate',r.rate,'burden',r.burden_factor,'effective',r.effective_date,'expires',r.expiration_date,
      'current',r.is_current,'active',c.is_active,'method',r.cost_method)
      INTO actual FROM public.labor_rates r JOIN public.labor_classes c ON c.id=r.labor_class_id
      WHERE r.id=rate_id FOR SHARE OF r,c;
    IF l.labor_class_id IS NOT NULL AND l.labor_class_id IS DISTINCT FROM (actual->>'entityId')::uuid THEN RAISE EXCEPTION 'Labor class mismatch.'; END IF;
    IF actual->>'method' IS DISTINCT FROM 'HOURLY' OR l.crew_size<=0 OR l.duration<=0 THEN RAISE EXCEPTION 'Hourly labor and positive crew duration required.'; END IF;
  ELSIF kind='SUBCONTRACT' THEN
    SELECT jsonb_build_object('id',r.id,'kind',kind,'entityId',r.subcontractor_id,'vendorId',NULL,'unit',r.unit_code,
      'rate',r.rate,'burden',0,'effective',r.effective_date,'expires',NULL,
      'current',r.is_current,'active',sc.status='ACTIVE','method',NULL)
      INTO actual FROM public.subcontractor_rates r JOIN public.subcontractors sc ON sc.id=r.subcontractor_id
      WHERE r.id=rate_id FOR SHARE OF r,sc;
    IF l.subcontractor_id IS NOT NULL AND l.subcontractor_id IS DISTINCT FROM (actual->>'entityId')::uuid THEN RAISE EXCEPTION 'Subcontractor mismatch.'; END IF;
  ELSE RAISE EXCEPTION 'Unsupported rate type.';
  END IF;
  IF actual IS NULL OR actual IS DISTINCT FROM _quote OR NOT COALESCE((actual->>'current')::boolean,false)
    OR NOT COALESCE((actual->>'active')::boolean,false) OR actual->>'unit' IS DISTINCT FROM l.unit_code
    OR (actual->>'effective')::date>today OR ((actual->>'expires') IS NOT NULL AND (actual->>'expires')::date<today)
    OR (actual->>'rate')::numeric<=0 OR (actual->>'rate') IN ('NaN','Infinity','-Infinity')
    OR (actual->>'burden')::numeric<0 OR (actual->>'burden') IN ('NaN','Infinity','-Infinity')
    OR (kind<>'LABOR' AND l.quantity<=0) THEN RAISE EXCEPTION 'Rate changed, expired or no longer matches; review again.'; END IF;

  IF l.rate_snapshot @> actual AND l.unit_cost=(actual->>'rate')::numeric AND (kind<>'LABOR' OR l.burden_factor=(actual->>'burden')::numeric) THEN RAISE EXCEPTION 'This rate is already applied.'; END IF;

  UPDATE public.estimate_cost_lines SET
    unit_cost=(actual->>'rate')::numeric,
    burden_factor=CASE WHEN kind='LABOR' THEN (actual->>'burden')::numeric ELSE l.burden_factor END,
    material_id=CASE WHEN kind='MATERIAL' THEN (actual->>'entityId')::uuid ELSE l.material_id END,
    vendor_id=CASE WHEN kind='MATERIAL' THEN (actual->>'vendorId')::uuid ELSE l.vendor_id END,
    labor_class_id=CASE WHEN kind='LABOR' THEN (actual->>'entityId')::uuid ELSE l.labor_class_id END,
    subcontractor_id=CASE WHEN kind='SUBCONTRACT' THEN (actual->>'entityId')::uuid ELSE l.subcontractor_id END,
    basis='VERIFIED', basis_source_ref='Catalog rate '||rate_id::text,
    rate_snapshot=actual||jsonb_build_object('captured_at',now(),'is_current',true,'expiration_date',actual->'expires',
      CASE kind WHEN 'MATERIAL' THEN 'vendor_rate_id' WHEN 'LABOR' THEN 'labor_rate_id' ELSE 'subcontractor_rate_id' END,rate_id)
    WHERE id=_line_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rate application failed.'; END IF;
  -- Existing append-only audit surface. Failure rolls back the pricing change too.
  INSERT INTO public.audit_events(actor_id,action,record_type,record_id,record_label,previous_value,new_value)
    VALUES(actor,'APPLY_REVIEWED_CATALOG_RATE','estimate_cost_line',l.id,l.description,
      jsonb_build_object('rate',l.unit_cost,'burden',l.burden_factor,'revision',l.updated_at)::text,
      jsonb_build_object('version_id',v.id,'scope_id',s.id,'quote',actual,'version_revision',v.updated_at,'line_revision',l.updated_at)::text);
  RETURN l.id;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.apply_reviewed_catalog_rate(uuid,uuid,uuid,timestamptz,timestamptz,timestamptz,jsonb,jsonb) FROM PUBLIC, anon;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.apply_reviewed_catalog_rate(uuid,uuid,uuid,timestamptz,timestamptz,timestamptz,jsonb,jsonb) TO authenticated;
