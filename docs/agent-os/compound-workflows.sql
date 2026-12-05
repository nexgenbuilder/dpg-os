-- Scoped compound workflows for the independent DPG rehearsal.
CREATE FUNCTION dpg_agent_private.read_project_context(p_key uuid,p_digest text,p_project text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE actor uuid; p public.projects%rowtype; matches jsonb; payload jsonb; omitted text[]:=array[]::text[]; needle text;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,array['projects.read']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 needle:=lower(btrim(p_project));
 IF needle IS NULL OR length(needle) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid project reference'; END IF;
 SELECT * INTO p FROM public.projects WHERE id::text=needle OR lower(project_code)=needle;
 IF NOT FOUND THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) INTO matches FROM (SELECT id,project_code,name,city FROM public.projects WHERE position(needle in lower(name))>0 ORDER BY name,id LIMIT 6)x;
  IF jsonb_array_length(matches)<>1 THEN RETURN jsonb_build_object('found',false,'ambiguous',jsonb_array_length(matches)>1,'matches',matches); END IF;
  SELECT * INTO p FROM public.projects WHERE id=(matches->0->>'id')::uuid;
 END IF;
 payload:=jsonb_build_object('found',true,'project',jsonb_build_object('id',p.id,'code',p.project_code,'name',p.name,'city',p.city,'status',p.status,'progress',p.progress,'phase',p.current_phase,'target_completion',p.target_completion,'contact_id',p.contact_id,'opportunity_id',p.opportunity_id,'property_id',p.property_id),'portal_path','/os/projects');
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['crm.read']) IS NOT NULL THEN
  payload:=payload||jsonb_build_object('customer',(SELECT jsonb_build_object('id',id,'name',concat_ws(' ',first_name,last_name),'email',email,'city',city) FROM public.contacts WHERE id=p.contact_id),'opportunity',(SELECT jsonb_build_object('id',id,'code',opportunity_code,'name',name,'stage',stage,'next_action',next_action,'next_action_at',next_action_at) FROM public.opportunities WHERE id=p.opportunity_id));
 ELSE omitted:=array_append(omitted,'crm.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['finance.read']) IS NOT NULL THEN
  payload:=payload||jsonb_build_object('billing',jsonb_build_object('contract_value',p.contract_value,'estimated_cost',p.estimated_cost,'invoice_count',(SELECT count(*) FROM public.invoices WHERE project_id=p.id),'issued_total',(SELECT coalesce(sum(total),0) FROM public.invoices WHERE project_id=p.id AND status NOT IN ('DRAFT','VOID')),'recorded_payments',(SELECT coalesce(sum(amount),0) FROM public.payments WHERE project_id=p.id),'expense_total',(SELECT coalesce(sum(amount),0) FROM public.expenses WHERE project_id=p.id),'invoices',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT i.id,i.invoice_number,i.status,i.due_date,i.total,(SELECT coalesce(sum(amount),0) FROM public.payments WHERE invoice_id=i.id) collected FROM public.invoices i WHERE i.project_id=p.id ORDER BY i.due_date,i.id LIMIT 20)x)));
 ELSE omitted:=array_append(omitted,'finance.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['work.read']) IS NOT NULL THEN
  payload:=payload||jsonb_build_object('work',jsonb_build_object('open_task_count',(SELECT count(*) FROM public.tasks WHERE related_type='project' AND related_id=p.id AND completed_at IS NULL AND status::text NOT IN ('COMPLETED','CANCELLED')),'tasks',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT id,title,status,priority,due_at,assigned_to FROM public.tasks WHERE related_type='project' AND related_id=p.id ORDER BY due_at,id LIMIT 20)x),'milestone_count',(SELECT count(*) FROM public.project_milestones WHERE project_id=p.id),'milestones',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT id,name,due_date,completed_at FROM public.project_milestones WHERE project_id=p.id ORDER BY due_date,id LIMIT 20)x)));
 ELSE omitted:=array_append(omitted,'work.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['estimating.read']) IS NOT NULL THEN
  payload:=payload||jsonb_build_object('estimating',jsonb_build_object('version_count',(SELECT count(*) FROM public.estimates e JOIN public.estimate_versions v ON v.estimate_id=e.id WHERE e.opportunity_id=p.opportunity_id AND NOT e.is_archived),'versions',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT e.id AS estimate_id,e.estimate_code,e.name,v.id AS version_id,v.version_number,v.status,v.selling_price,v.projected_cost FROM public.estimates e JOIN public.estimate_versions v ON v.estimate_id=e.id WHERE e.opportunity_id=p.opportunity_id AND NOT e.is_archived ORDER BY e.id,v.version_number DESC LIMIT 20)x)));
 ELSE omitted:=array_append(omitted,'estimating.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['materials.read']) IS NOT NULL THEN
  payload:=payload||jsonb_build_object('materials',jsonb_build_object('item_count',(SELECT count(*) FROM public.material_list_items i JOIN public.material_lists l ON l.id=i.material_list_id WHERE l.project_id=p.id),'items',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT i.id,l.id AS list_id,l.title,l.stage,i.name,i.quantity,i.unit,i.vendor_name FROM public.material_list_items i JOIN public.material_lists l ON l.id=i.material_list_id WHERE l.project_id=p.id ORDER BY l.id,i.sort_order,i.id LIMIT 20)x)));
 ELSE omitted:=array_append(omitted,'materials.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['workforce.read']) IS NOT NULL THEN
  payload:=payload||jsonb_build_object('workforce',(SELECT jsonb_build_object('workdays',count(*),'scheduled_minutes',coalesce(sum(scheduled_minutes),0),'actual_minutes',coalesce(sum(actual_minutes),0),'unconfirmed_past_days',count(*) FILTER(WHERE actual_minutes IS NULL AND work_date<=current_date),'confirmed_base_wages',coalesce(round(sum(actual_minutes::numeric*hourly_rate_cents/6000),2),0),'confirmed_burdened_cost',coalesce(round(sum(actual_minutes::numeric*hourly_rate_cents/6000*(1+burden_bps::numeric/10000)),2),0)) FROM public.workforce_days WHERE project_id=p.id));
 ELSE omitted:=array_append(omitted,'workforce.read'); END IF;
 RETURN payload||jsonb_build_object('omitted_sections',omitted,'detail_limit_per_section',20,'data_source','seed','generated_at',statement_timestamp());
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_project_context(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_project_context(uuid,text,text) TO dpg_agent_metadata;

-- One durable receipt per connection/request, retained across key rotation.
CREATE TABLE dpg_agent_private.rehearsal_command_receipts (
 connection_id uuid NOT NULL REFERENCES dpg_agent_private.connections(id) ON DELETE CASCADE,
 request_id text NOT NULL, execution_id uuid NOT NULL, employee_id uuid NOT NULL,
 operation text NOT NULL, input jsonb NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(connection_id,request_id)
);
ALTER TABLE dpg_agent_private.rehearsal_command_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.rehearsal_command_receipts FROM PUBLIC,anon,authenticated;
CREATE FUNCTION dpg_agent_private.create_invoice_bundle(p_key uuid,p_digest text,p_execution uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE actor uuid; conn uuid; project_id_value uuid; target public.projects%rowtype; request_id_value text; inv uuid; code text; line jsonb; detail text; qty numeric; price numeric; amount numeric; total_amount numeric:=0; idx integer:=0; prior dpg_agent_private.rehearsal_command_receipts%rowtype; payload jsonb;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,array['projects.read','finance.read','finance.draft']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT connection_id INTO conn FROM dpg_agent_private.credentials WHERE id=p_key;
 IF NOT EXISTS(SELECT 1 FROM dpg_agent_private.execution_events WHERE execution_id=p_execution AND connection_id=conn AND employee_id=actor AND operation='create_invoice_bundle' AND phase='started') THEN RAISE EXCEPTION 'Missing execution audit'; END IF;
 request_id_value:=p_input->>'request_id';
 IF request_id_value IS NULL OR request_id_value !~ '^[a-zA-Z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'Invalid request identifier'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(conn::text||':'||request_id_value,0));
 SELECT * INTO prior FROM dpg_agent_private.rehearsal_command_receipts WHERE connection_id=conn AND request_id=request_id_value;
 IF FOUND THEN
  IF prior.operation<>'create_invoice_bundle' OR prior.input<>p_input THEN RAISE EXCEPTION 'Request identifier already used with different input'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 project_id_value:=(p_input->>'project_id')::uuid;
 SELECT * INTO target FROM public.projects WHERE id=project_id_value AND project_code LIKE 'DEMO-P-%' AND status::text NOT IN ('CANCELLED','COMPLETE','COMPLETED');
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active rehearsal project'; END IF;
 IF jsonb_typeof(p_input->'lines') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Lines must be an array'; END IF;
 IF jsonb_array_length(p_input->'lines') NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Choose 1 to 20 invoice lines'; END IF;
 IF coalesce(length(btrim(p_input->>'milestone')),0) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid milestone'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(p_input->'lines') LOOP
  detail:=btrim(line->>'description'); qty:=(line->>'quantity')::numeric; price:=(line->>'unit_price')::numeric;
  IF detail IS NULL OR length(detail) NOT BETWEEN 1 AND 500 OR qty IS NULL OR price IS NULL OR qty::text='NaN' OR price::text='NaN' OR qty NOT BETWEEN .01 AND 100000 OR price NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'Invalid invoice line'; END IF;
  total_amount:=total_amount+round(qty*price,2);
 END LOOP;
 IF total_amount>10000000 THEN RAISE EXCEPTION 'Draft total exceeds rehearsal limit'; END IF;
 inv:=md5('dpg-invoice-bundle:'||conn::text||':'||request_id_value)::uuid; code:='DEMO-AI-INV-'||substr(inv::text,1,12);
 INSERT INTO public.invoices(id,invoice_number,project_id,contact_id,issue_date,due_date,status,milestone,subtotal,tax,total,notes)
 VALUES(inv,code,target.id,target.contact_id,current_date,current_date+30,'DRAFT',btrim(p_input->>'milestone'),total_amount,0,total_amount,'[DEMO] Agent-created draft; verify tax and billing before issue.');
 FOR line IN SELECT value FROM jsonb_array_elements(p_input->'lines') LOOP
  idx:=idx+1; qty:=(line->>'quantity')::numeric; price:=(line->>'unit_price')::numeric; amount:=round(qty*price,2);
  INSERT INTO public.invoice_items(id,invoice_id,description,quantity,unit_price,amount,sort_order) VALUES(md5(inv::text||':'||idx)::uuid,inv,btrim(line->>'description'),qty,price,amount,idx);
 END LOOP;
 payload:=jsonb_build_object('id',inv,'number',code,'project_id',target.id,'status','DRAFT','total',total_amount,'line_count',idx,'portal_path','/os/financials','original_execution_id',p_execution,'sent',false);
 INSERT INTO dpg_agent_private.rehearsal_command_receipts(connection_id,request_id,execution_id,employee_id,operation,input,result) VALUES(conn,request_id_value,p_execution,actor,'create_invoice_bundle',p_input,payload);
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.create_invoice_bundle(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.create_invoice_bundle(uuid,text,uuid,jsonb) TO dpg_agent_metadata;