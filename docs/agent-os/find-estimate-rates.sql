-- Staging-only candidate discovery; no price is selected or written.
CREATE FUNCTION dpg_agent_private.find_estimate_rates(p_key uuid,p_digest text,p_requests jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE item jsonb; kind text; term text; unit text; candidates jsonb; results jsonb:='[]'; n integer:=0;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.read','finance.read','materials.read']) IS NULL THEN RETURN NULL; END IF;
 IF jsonb_typeof(p_requests) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Requests must be an array'; END IF;
 IF jsonb_array_length(p_requests) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Choose 1 to 20 rate requests'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_requests) LOOP
  kind:=item->>'kind'; term:=lower(btrim(item->>'query')); unit:=btrim(item->>'unit_code'); n:=n+1;
  IF kind IS NULL OR kind NOT IN ('MATERIAL','LABOR','SUBCONTRACT') OR term IS NULL OR length(term) NOT BETWEEN 2 AND 100 OR unit IS NULL OR length(unit) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Invalid rate request'; END IF;
  IF kind='MATERIAL' THEN
   SELECT jsonb_agg(to_jsonb(t) ORDER BY t.exact_match DESC,t.effective_date DESC,t.rate_id) INTO candidates FROM (
    SELECT r.id AS rate_id,m.id AS entity_id,m.name AS entity_name,v.id AS vendor_id,v.name AS vendor_name,r.unit_code,r.cost_per_unit AS rate,0::numeric AS burden_factor,r.effective_date,r.expiration_date,
    (lower(m.name)=term OR lower(coalesce(m.sku,''))=term OR m.id::text=term OR r.id::text=term) AS exact_match
    FROM public.vendor_material_rates r JOIN public.materials m ON m.id=r.material_id JOIN public.vendors v ON v.id=r.vendor_id
    WHERE m.is_active AND v.is_active AND r.is_current AND r.effective_date<=CURRENT_DATE AND (r.expiration_date IS NULL OR r.expiration_date>=CURRENT_DATE) AND r.cost_per_unit>0 AND r.unit_code=unit
    AND (strpos(lower(m.name),term)>0 OR strpos(lower(coalesce(m.sku,'')),term)>0 OR m.id::text=term OR r.id::text=term)
    ORDER BY exact_match DESC,r.effective_date DESC,r.id LIMIT 11)t;
  ELSIF kind='LABOR' THEN
   SELECT jsonb_agg(to_jsonb(t) ORDER BY t.exact_match DESC,t.effective_date DESC,t.rate_id) INTO candidates FROM (
    SELECT r.id AS rate_id,c.id AS entity_id,c.name AS entity_name,r.unit_code,r.rate,r.burden_factor,r.cost_method,r.effective_date,r.expiration_date,
    (lower(c.name)=term OR c.id::text=term OR r.id::text=term) AS exact_match
    FROM public.labor_rates r JOIN public.labor_classes c ON c.id=r.labor_class_id
    WHERE c.is_active AND r.is_current AND r.effective_date<=CURRENT_DATE AND (r.expiration_date IS NULL OR r.expiration_date>=CURRENT_DATE) AND r.rate>0 AND r.burden_factor>=0 AND r.cost_method='HOURLY' AND r.unit_code='HOUR' AND r.unit_code=unit
    AND (strpos(lower(c.name),term)>0 OR c.id::text=term OR r.id::text=term)
    ORDER BY exact_match DESC,r.effective_date DESC,r.id LIMIT 11)t;
  ELSE
   SELECT jsonb_agg(to_jsonb(t) ORDER BY t.exact_match DESC,t.effective_date DESC,t.rate_id) INTO candidates FROM (
    SELECT r.id AS rate_id,s.id AS entity_id,s.name AS entity_name,r.trade,r.unit_code,r.rate,0::numeric AS burden_factor,r.effective_date,
    (lower(s.name)=term OR lower(r.trade)=term OR s.id::text=term OR r.id::text=term) AS exact_match
    FROM public.subcontractor_rates r JOIN public.subcontractors s ON s.id=r.subcontractor_id
    WHERE s.status='ACTIVE' AND r.is_current AND r.effective_date<=CURRENT_DATE AND r.rate>0 AND r.unit_code=unit
    AND (strpos(lower(s.name),term)>0 OR strpos(lower(r.trade),term)>0 OR s.id::text=term OR r.id::text=term)
    ORDER BY exact_match DESC,r.effective_date DESC,r.id LIMIT 11)t;
  END IF;
  candidates:=coalesce(candidates,'[]'::jsonb);
  results:=results||jsonb_build_array(jsonb_build_object('index',n,'kind',kind,'query',item->>'query','unit_code',unit,
   'status',CASE jsonb_array_length(candidates) WHEN 0 THEN 'not_found' WHEN 1 THEN 'candidate' ELSE 'multiple_candidates' END,
   'has_more',jsonb_array_length(candidates)>10,'candidates',candidates-10));
 END LOOP;
 RETURN jsonb_build_object('as_of',CURRENT_DATE,'requests',results,'note','Current catalog candidates only. Not selected, not saved, not approved. Missing rates remain unresolved; no automatic unit conversion.');
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.find_estimate_rates(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.find_estimate_rates(uuid,text,jsonb) TO dpg_agent_metadata;
