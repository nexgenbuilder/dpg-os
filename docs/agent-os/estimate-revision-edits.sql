-- Candidate targeted draft edits; apply only with the reviewed revision workflow.
-- The metadata server computes totals with calcEstimate; agents cannot supply summaries.
CREATE FUNCTION dpg_agent_private.prepare_estimate_revision_edit(p_key uuid,p_digest text,p_execution uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='UTC' AS $$
DECLARE actor uuid; conn uuid; prior dpg_agent_private.rehearsal_command_receipts%rowtype; snapshot jsonb;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.draft','estimating.read','finance.read','materials.read','crm.read']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT connection_id INTO conn FROM dpg_agent_private.credentials WHERE id=p_key;
 IF NOT EXISTS(SELECT 1 FROM dpg_agent_private.execution_events WHERE execution_id=p_execution AND connection_id=conn AND employee_id=actor AND operation='apply_estimate_revision_edits' AND phase='started') THEN RAISE EXCEPTION 'Missing execution audit'; END IF;
 SELECT * INTO prior FROM dpg_agent_private.rehearsal_command_receipts WHERE connection_id=conn AND request_id=p_input->>'request_id';
 IF FOUND THEN
  IF prior.operation<>'apply_estimate_revision_edits' OR prior.input<>p_input THEN RAISE EXCEPTION 'Request identifier already used with different input'; END IF;
  RETURN jsonb_build_object('receipt',prior.result||jsonb_build_object('replayed',true));
 END IF;
 snapshot:=dpg_agent_private.estimate_revision_snapshot((p_input->>'source_version_id')::uuid);
 IF snapshot IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('snapshot',snapshot);
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.prepare_estimate_revision_edit(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.prepare_estimate_revision_edit(uuid,text,uuid,jsonb) TO dpg_agent_metadata;

CREATE FUNCTION dpg_agent_private.apply_estimate_revision_edits(p_key uuid,p_digest text,p_execution uuid,p_input jsonb,p_totals jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='UTC' AS $$
DECLARE actor uuid; conn uuid; req text; reason text; vid uuid; eid uuid; prior dpg_agent_private.rehearsal_command_receipts%rowtype;
 v public.estimate_versions%rowtype; l public.estimate_cost_lines%rowtype; snapshot jsonb; item jsonb; kind text; rid uuid; val numeric; lim numeric;
 price numeric; cost numeric; profit numeric; margin numeric; markup numeric; result jsonb; n integer:=0;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.draft','estimating.read','finance.read','materials.read','crm.read']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT connection_id INTO conn FROM dpg_agent_private.credentials WHERE id=p_key;
 IF NOT EXISTS(SELECT 1 FROM dpg_agent_private.execution_events WHERE execution_id=p_execution AND connection_id=conn AND employee_id=actor AND operation='apply_estimate_revision_edits' AND phase='started') THEN RAISE EXCEPTION 'Missing execution audit'; END IF;
 req:=p_input->>'request_id'; reason:=btrim(p_input->>'revision_reason'); vid:=(p_input->>'source_version_id')::uuid;
 IF req IS NULL OR req !~ '^[a-zA-Z0-9_-]{8,100}$' OR coalesce(length(reason),0) NOT BETWEEN 1 AND 500 OR vid IS NULL OR coalesce(p_input->>'source_fingerprint','') !~ '^[a-f0-9]{32}$' THEN RAISE EXCEPTION 'Invalid edit request'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(conn::text||':'||req,0));
 SELECT * INTO prior FROM dpg_agent_private.rehearsal_command_receipts WHERE connection_id=conn AND request_id=req;
 IF FOUND THEN
  IF prior.operation<>'apply_estimate_revision_edits' OR prior.input<>p_input THEN RAISE EXCEPTION 'Request identifier already used with different input'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 SELECT e.id INTO eid FROM public.estimates e JOIN public.estimate_versions ver ON ver.estimate_id=e.id
 JOIN public.opportunities o ON o.id=e.opportunity_id WHERE ver.id=vid AND NOT e.is_archived AND o.opportunity_code LIKE 'DEMO-O-%' AND o.stage::text NOT IN ('WON','LOST') FOR UPDATE OF e;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an open rehearsal estimate'; END IF;
 SELECT * INTO v FROM public.estimate_versions WHERE id=vid AND estimate_id=eid FOR UPDATE;
 IF NOT FOUND OR v.status<>'DRAFT' OR v.source_version_id IS NULL THEN RAISE EXCEPTION 'Choose an editable revision draft'; END IF;
 snapshot:=dpg_agent_private.estimate_revision_snapshot(vid);
 IF snapshot IS NULL OR snapshot->>'source_fingerprint' IS DISTINCT FROM p_input->>'source_fingerprint' THEN RAISE EXCEPTION 'Source estimate changed; review again'; END IF;
 IF jsonb_typeof(p_input->'changes') IS DISTINCT FROM 'array' OR jsonb_array_length(p_input->'changes')>50 THEN RAISE EXCEPTION 'Invalid change list'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_input->'changes') x GROUP BY x->>'kind',x->>'record_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate edit'; END IF;
 IF coalesce(p_input->>'price_mode','') NOT IN ('KEEP_PRICE','SET_PRICE','TARGET_MARGIN') OR
    (p_input->>'price_mode'='KEEP_PRICE' AND ((p_input->>'price_value') IS NOT NULL OR jsonb_array_length(p_input->'changes')=0)) OR
    (p_input->>'price_mode'<>'KEEP_PRICE' AND (jsonb_typeof(p_input->'price_value') IS DISTINCT FROM 'number' OR (p_input->>'price_value')::numeric<=0 OR (p_input->>'price_value')::numeric>1000000)) OR
    (p_input->>'price_mode'='TARGET_MARGIN' AND (p_input->>'price_value')::numeric>95) THEN RAISE EXCEPTION 'Invalid pricing mode'; END IF;
 price:=(p_totals->>'selling_price')::numeric; cost:=(p_totals->>'projected_cost')::numeric; profit:=(p_totals->>'projected_profit')::numeric;
 margin:=(p_totals->>'margin_percent')::numeric; markup:=(p_totals->>'markup_percent')::numeric;
 IF price IS NULL OR price NOT BETWEEN .01 AND 1000000 OR cost IS NULL OR cost NOT BETWEEN 0 AND 10000000 OR profit IS NULL OR profit<>round(price-cost,2) OR margin IS NULL OR margin NOT BETWEEN -100000000000 AND 100 OR markup IS NULL OR markup NOT BETWEEN -100 AND 10000000000 OR
  (p_input->>'price_mode'='KEEP_PRICE' AND price<>round(v.selling_price,2)) OR
  (p_input->>'price_mode'='SET_PRICE' AND price<>round((p_input->>'price_value')::numeric,2)) THEN RAISE EXCEPTION 'Invalid calculated summary'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_input->'changes') LOOP
  kind:=item->>'kind'; rid:=(item->>'record_id')::uuid; val:=(item->>'value')::numeric;
  lim:=CASE kind WHEN 'labor_crew_size' THEN 100 WHEN 'labor_duration' THEN 10000 WHEN 'line_unit_cost' THEN 1000000 WHEN 'allowance_amount' THEN 1000000 ELSE 100000 END;
  IF kind IS NULL OR kind NOT IN ('scope_quantity','line_quantity','labor_duration','labor_crew_size','line_unit_cost','allowance_amount') OR rid IS NULL OR jsonb_typeof(item->'value') IS DISTINCT FROM 'number' OR val IS NULL OR val<=0 OR val>lim OR (kind='labor_crew_size' AND val<>trunc(val)) THEN RAISE EXCEPTION 'Invalid edit'; END IF;
  IF kind='scope_quantity' THEN
   UPDATE public.estimate_scopes SET quantity=val,updated_at=now() WHERE id=rid AND version_id=vid;
   IF NOT FOUND THEN RAISE EXCEPTION 'Scope outside revision'; END IF;
  ELSE
   SELECT cl.* INTO l FROM public.estimate_cost_lines cl JOIN public.estimate_scopes s ON s.id=cl.scope_id WHERE cl.id=rid AND s.version_id=vid AND cl.responsibility='DPG' FOR UPDATE OF cl;
   IF NOT FOUND THEN RAISE EXCEPTION 'Cost line outside revision'; END IF;
   IF (kind='line_quantity' AND l.line_type IN ('LABOR','ALLOWANCE')) OR (kind IN ('labor_duration','labor_crew_size') AND (l.line_type<>'LABOR' OR l.unit_code<>'HOUR')) OR
      (kind='allowance_amount' AND l.line_type<>'ALLOWANCE') OR (kind='line_unit_cost' AND l.line_type='ALLOWANCE') THEN RAISE EXCEPTION 'Wrong cost line field'; END IF;
   UPDATE public.estimate_cost_lines SET
    quantity=CASE WHEN kind='line_quantity' THEN val ELSE quantity END,
    duration=CASE WHEN kind='labor_duration' THEN val ELSE duration END,
    crew_size=CASE WHEN kind='labor_crew_size' THEN val ELSE crew_size END,
    unit_cost=CASE WHEN kind='line_unit_cost' THEN val ELSE unit_cost END,
    allowance_amount=CASE WHEN kind='allowance_amount' THEN val ELSE allowance_amount END,
    basis=CASE WHEN kind IN ('line_unit_cost','allowance_amount') OR basis='VERIFIED' THEN 'ESTIMATED' ELSE basis END,
    basis_source_ref=CASE WHEN kind IN ('line_unit_cost','allowance_amount') THEN left('Agent revision: '||reason,500) ELSE basis_source_ref END,
    rate_snapshot=CASE WHEN kind IN ('line_unit_cost','allowance_amount') THEN '{}'::jsonb ELSE rate_snapshot END,
    updated_at=now() WHERE id=rid;
  END IF;
  n:=n+1;
 END LOOP;
 UPDATE public.estimate_versions SET selling_price=price,projected_cost=cost,projected_profit=profit,projected_margin=margin,projected_markup=markup,updated_at=now() WHERE id=vid AND status='DRAFT';
 INSERT INTO public.audit_events(actor_id,action,record_type,record_id,record_label,previous_value,new_value)
 VALUES(actor,'ESTIMATE_REVISION_EDITED','estimate_version',vid,reason,jsonb_build_object('fingerprint',p_input->>'source_fingerprint','selling_price',v.selling_price,'projected_cost',v.projected_cost)::text,jsonb_build_object('changes',p_input->'changes','totals',p_totals)::text);
 result:=jsonb_build_object('estimate_id',eid,'version_id',vid,'status','DRAFT','changed_count',n,'totals',p_totals,'pricing_status','PROVISIONAL_REVIEW_REQUIRED','approved',false,'sent',false,'original_execution_id',p_execution,'portal_path','/os/estimating/'||eid::text);
 INSERT INTO dpg_agent_private.rehearsal_command_receipts(connection_id,request_id,execution_id,employee_id,operation,input,result) VALUES(conn,req,p_execution,actor,'apply_estimate_revision_edits',p_input,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.apply_estimate_revision_edits(uuid,text,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.apply_estimate_revision_edits(uuid,text,uuid,jsonb,jsonb) TO dpg_agent_metadata;
