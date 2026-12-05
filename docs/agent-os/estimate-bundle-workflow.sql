-- Candidate only: deploy after native database and transport acceptance.
-- The private metadata runtime supplies the financial summary from calcEstimate.
-- External agents never supply p_totals directly.
CREATE FUNCTION dpg_agent_private.create_estimate_bundle(p_key uuid,p_digest text,p_execution uuid,p_input jsonb,p_totals jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE actor uuid; conn uuid; opp public.opportunities%rowtype; prior dpg_agent_private.rehearsal_command_receipts%rowtype;
 req text; eid uuid; vid uuid; sid uuid; lid uuid; sc jsonb; ln jsonb; f jsonb; b jsonb; result jsonb;
 ns integer:=0; nl integer:=0; li integer; fi integer; price numeric; cost numeric; profit numeric; margin numeric; markup numeric; q numeric; uc text; basis_value text; selected boolean;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.draft','estimating.read','crm.read','finance.read']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT connection_id INTO conn FROM dpg_agent_private.credentials WHERE id=p_key;
 IF NOT EXISTS(SELECT 1 FROM dpg_agent_private.execution_events WHERE execution_id=p_execution AND connection_id=conn AND employee_id=actor AND operation='create_estimate_bundle' AND phase='started') THEN RAISE EXCEPTION 'Missing execution audit'; END IF;
 req:=p_input->>'request_id';
 IF req IS NULL OR req !~ '^[a-zA-Z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'Invalid request identifier'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(conn::text||':'||req,0));
 SELECT * INTO prior FROM dpg_agent_private.rehearsal_command_receipts WHERE connection_id=conn AND request_id=req;
 IF FOUND THEN
  IF prior.operation<>'create_estimate_bundle' OR prior.input<>p_input THEN RAISE EXCEPTION 'Request identifier already used with different input'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 SELECT * INTO opp FROM public.opportunities WHERE id=(p_input->>'opportunity_id')::uuid AND opportunity_code LIKE 'DEMO-O-%' AND stage::text NOT IN ('WON','LOST') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an open rehearsal opportunity'; END IF;
 IF coalesce(length(btrim(p_input->>'name')),0) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid estimate name'; END IF;
 b:=p_input->'bundle';
 IF jsonb_typeof(b->'scopes') IS DISTINCT FROM 'array' OR jsonb_typeof(b->'project_factors') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid bundle'; END IF;
 IF jsonb_array_length(b->'scopes') NOT BETWEEN 1 AND 10 OR jsonb_array_length(b->'project_factors')>5 THEN RAISE EXCEPTION 'Bundle limit exceeded'; END IF;
 price:=(p_totals->>'selling_price')::numeric; cost:=(p_totals->>'projected_cost')::numeric; profit:=(p_totals->>'projected_profit')::numeric; margin:=(p_totals->>'margin_percent')::numeric; markup:=(p_totals->>'markup_percent')::numeric;
 IF price IS NULL OR price NOT BETWEEN .01 AND 1000000 OR price<>round((b->>'selling_price')::numeric,2) OR cost IS NULL OR cost NOT BETWEEN 0 AND 10000000 OR profit IS NULL OR profit<>round(price-cost,2) OR margin IS NULL OR margin NOT BETWEEN -100000000000 AND 100 OR markup IS NULL OR markup NOT BETWEEN -100 AND 10000000000 THEN RAISE EXCEPTION 'Invalid calculated summary'; END IF;
 eid:=md5('dpg-estimate-bundle:'||conn::text||':'||req)::uuid; vid:=md5(eid::text||':version')::uuid;
 INSERT INTO public.estimates(id,estimate_code,name,opportunity_id,contact_id,property_id,description,created_by)
 VALUES(eid,'DEMO-AI-EST-'||substr(eid::text,1,12),'[DEMO] '||btrim(p_input->>'name'),opp.id,opp.contact_id,opp.property_id,'Agent draft — provisional cost assumptions only',actor);
 INSERT INTO public.estimate_versions(id,estimate_id,version_number,status,selling_price,projected_cost,projected_profit,projected_margin,projected_markup,notes,created_by)
 VALUES(vid,eid,1,'DRAFT',price,cost,profit,margin,markup,'[DEMO] Provisional pricing. Review all quantities, source evidence, rates and customer scope before approval.',actor);
 FOR sc IN SELECT value FROM jsonb_array_elements(b->'scopes') LOOP
  ns:=ns+1; li:=0; sid:=md5(vid::text||':scope:'||ns)::uuid;
  q:=(sc->>'quantity')::numeric; uc:=sc->>'unit_code';
  IF coalesce(length(btrim(sc->>'name')),0) NOT BETWEEN 1 AND 200 OR q IS NULL OR q NOT BETWEEN 0 AND 100000 OR NOT EXISTS(SELECT 1 FROM public.measurement_units WHERE code=uc AND is_active) THEN RAISE EXCEPTION 'Invalid scope or unit'; END IF;
  IF sc->>'execution_method' IS NULL OR sc->>'execution_method' NOT IN ('SELF_PERFORM','SUBCONTRACT','HYBRID') OR sc->>'commercial_class' IS NULL OR sc->>'commercial_class' NOT IN ('BASE','OPTIONAL','ALTERNATE','EXCLUDED') OR sc->>'selection' IS NULL OR sc->>'selection' NOT IN ('INCLUDED','NOT_INCLUDED') THEN RAISE EXCEPTION 'Invalid scope classification'; END IF;
  IF jsonb_typeof(sc->'lines') IS DISTINCT FROM 'array' OR jsonb_typeof(sc->'factors') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid scope contents'; END IF;
  IF jsonb_array_length(sc->'lines')>20 OR jsonb_array_length(sc->'factors')>5 THEN RAISE EXCEPTION 'Scope limit exceeded'; END IF;
  selected:=sc->>'commercial_class'='BASE' OR (sc->>'commercial_class' IN ('OPTIONAL','ALTERNATE') AND sc->>'selection'='INCLUDED');
  IF selected AND jsonb_array_length(sc->'lines')=0 THEN RAISE EXCEPTION 'Selected scope has no lines'; END IF;
  INSERT INTO public.estimate_scopes(id,version_id,name,quantity,unit_code,execution_method,commercial_class,is_selected,sort_order)
  VALUES(sid,vid,btrim(sc->>'name'),q,uc,sc->>'execution_method',sc->>'commercial_class',sc->>'commercial_class' IN ('OPTIONAL','ALTERNATE') AND sc->>'selection'='INCLUDED',ns);
  FOR ln IN SELECT value FROM jsonb_array_elements(sc->'lines') LOOP
   li:=li+1; nl:=nl+1; lid:=md5(sid::text||':line:'||li)::uuid; basis_value:=ln->>'basis';
   IF basis_value IS NULL OR basis_value NOT IN ('ESTIMATED','ASSUMPTION','UNKNOWN') OR coalesce(length(btrim(ln->>'description')),0) NOT BETWEEN 1 AND 500 OR NOT EXISTS(SELECT 1 FROM public.measurement_units WHERE code=ln->>'unit_code' AND is_active) THEN RAISE EXCEPTION 'Invalid provisional line'; END IF;
   IF selected AND ln->>'responsibility'='DPG' AND (basis_value='UNKNOWN' OR coalesce((ln->>CASE WHEN ln->>'line_type'='ALLOWANCE' THEN 'allowance_amount' ELSE 'unit_cost' END)::numeric,0)<=0) THEN RAISE EXCEPTION 'Selected cost is unresolved'; END IF;
   IF jsonb_typeof(ln->'factors') IS DISTINCT FROM 'array' OR jsonb_array_length(ln->'factors')>5 THEN RAISE EXCEPTION 'Invalid line factors'; END IF;
   INSERT INTO public.estimate_cost_lines(id,scope_id,line_type,responsibility,description,quantity,unit_code,unit_cost,waste_factor,burden_factor,crew_size,duration,allowance_amount,basis,basis_source_ref,sort_order)
   VALUES(lid,sid,ln->>'line_type',ln->>'responsibility',btrim(ln->>'description'),(ln->>'quantity')::numeric,ln->>'unit_code',coalesce((ln->>'unit_cost')::numeric,0),(ln->>'waste_factor')::numeric,(ln->>'burden_factor')::numeric,(ln->>'crew_size')::numeric,(ln->>'duration')::numeric,coalesce((ln->>'allowance_amount')::numeric,0),nullif(basis_value,'UNKNOWN'),ln->>'source_ref',li);
   fi:=0;
   FOR f IN SELECT value FROM jsonb_array_elements(ln->'factors') LOOP
    fi:=fi+1;
    INSERT INTO public.estimate_factor_applications(id,version_id,scope_id,cost_line_id,name,factor_type,value,calculation_mode,applies_to,sort_order)
    VALUES(md5(lid::text||':factor:'||fi)::uuid,vid,sid,lid,f->>'name',f->>'factor_type',(f->>'value')::numeric,f->>'calculation_mode','ALL',fi);
   END LOOP;
  END LOOP;
  fi:=0;
  FOR f IN SELECT value FROM jsonb_array_elements(sc->'factors') LOOP
   fi:=fi+1;
   INSERT INTO public.estimate_factor_applications(id,version_id,scope_id,name,factor_type,value,calculation_mode,applies_to,sort_order)
   VALUES(md5(sid::text||':factor:'||fi)::uuid,vid,sid,f->>'name',f->>'factor_type',(f->>'value')::numeric,f->>'calculation_mode','ALL',fi);
  END LOOP;
 END LOOP;
 fi:=0;
 FOR f IN SELECT value FROM jsonb_array_elements(b->'project_factors') LOOP
  fi:=fi+1;
  INSERT INTO public.estimate_factor_applications(id,version_id,name,factor_type,value,calculation_mode,applies_to,sort_order)
  VALUES(md5(vid::text||':factor:'||fi)::uuid,vid,f->>'name',f->>'factor_type',(f->>'value')::numeric,f->>'calculation_mode','ALL',fi);
 END LOOP;
 result:=jsonb_build_object('id',eid,'version_id',vid,'opportunity_id',opp.id,'status','DRAFT','scope_count',ns,'line_count',nl,'pricing_status','PROVISIONAL','totals',p_totals,'verified',false,'approved',false,'sent',false,'portal_path','/os/estimates','original_execution_id',p_execution);
 INSERT INTO dpg_agent_private.rehearsal_command_receipts(connection_id,request_id,execution_id,employee_id,operation,input,result) VALUES(conn,req,p_execution,actor,'create_estimate_bundle',p_input,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.create_estimate_bundle(uuid,text,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.create_estimate_bundle(uuid,text,uuid,jsonb,jsonb) TO dpg_agent_metadata;
