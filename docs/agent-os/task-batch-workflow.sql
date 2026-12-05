-- One atomic, retry-safe internal work plan linked to a fictional project or opportunity.
CREATE FUNCTION dpg_agent_private.create_rehearsal_task_batch(p_key uuid,p_digest text,p_execution uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE actor uuid; conn uuid; rel uuid; kind text; label text; req text; prior dpg_agent_private.rehearsal_command_receipts%rowtype; item jsonb; item_id uuid; n integer:=0; title_value text; description_value text; due_value timestamptz; priority_value public.priority_level; result_items jsonb:='[]'; payload jsonb;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,array['work.read','work.write']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 kind:=p_input->>'related_type';
 IF kind='project' THEN
  IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['projects.read']) IS NULL THEN RETURN NULL; END IF;
 ELSIF kind='opportunity' THEN
  IF dpg_agent_private.rehearsal_actor(p_key,p_digest,array['crm.read']) IS NULL THEN RETURN NULL; END IF;
 ELSE RAISE EXCEPTION 'Unsupported linked record type'; END IF;
 SELECT connection_id INTO conn FROM dpg_agent_private.credentials WHERE id=p_key;
 IF NOT EXISTS(SELECT 1 FROM dpg_agent_private.execution_events WHERE execution_id=p_execution AND connection_id=conn AND employee_id=actor AND operation='create_task_batch' AND phase='started') THEN RAISE EXCEPTION 'Missing execution audit'; END IF;
 req:=p_input->>'request_id';
 IF req IS NULL OR req !~ '^[a-zA-Z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'Invalid request identifier'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(conn::text||':'||req,0));
 SELECT * INTO prior FROM dpg_agent_private.rehearsal_command_receipts WHERE connection_id=conn AND request_id=req;
 IF FOUND THEN
  IF prior.operation<>'create_task_batch' OR prior.input<>p_input THEN RAISE EXCEPTION 'Request identifier already used with different input'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 rel:=(p_input->>'related_id')::uuid;
 IF kind='project' THEN SELECT name INTO label FROM public.projects WHERE id=rel AND project_code LIKE 'DEMO-P-%';
 ELSE SELECT name INTO label FROM public.opportunities WHERE id=rel AND opportunity_code LIKE 'DEMO-O-%'; END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose a fictional rehearsal record'; END IF;
 IF jsonb_typeof(p_input->'tasks') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Tasks must be an array'; END IF;
 IF jsonb_array_length(p_input->'tasks') NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'Choose 1 to 10 tasks'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_input->'tasks') LOOP
  title_value:=btrim(item->>'title'); description_value:=btrim(item->>'description');
  IF coalesce(length(title_value),0) NOT BETWEEN 1 AND 200 OR coalesce(length(description_value),0)>2000 OR description_value IS NULL THEN RAISE EXCEPTION 'Invalid task text'; END IF;
  IF item->>'priority' IS NULL OR item->>'priority' NOT IN ('LOW','MEDIUM','HIGH','URGENT') THEN RAISE EXCEPTION 'Invalid priority'; END IF;
  priority_value:=(item->>'priority')::public.priority_level;
  IF item->>'due_at' IS NULL OR item->>'due_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(Z|[+-][0-9]{2}:[0-9]{2})$' THEN RAISE EXCEPTION 'Use an explicit ISO timestamp'; END IF;
  due_value:=(item->>'due_at')::timestamptz;
  IF due_value<=statement_timestamp() OR due_value>statement_timestamp()+interval '365 days' THEN RAISE EXCEPTION 'Due date must be within the next year'; END IF;
  n:=n+1; item_id:=md5('dpg-task-batch:'||conn::text||':'||req||':'||n)::uuid;
  INSERT INTO public.tasks(id,title,description,assigned_to,created_by,due_at,priority,status,related_type,related_id,related_label)
  VALUES(item_id,title_value,'[DEMO] '||description_value,actor,actor,due_value,priority_value,'OPEN',kind,rel,label);
  result_items:=result_items||jsonb_build_array(jsonb_build_object('id',item_id,'title',title_value,'due_at',due_value,'priority',priority_value,'status','OPEN','assigned_to',actor));
 END LOOP;
 payload:=jsonb_build_object('related_type',kind,'related_id',rel,'created_count',n,'tasks',result_items,'original_execution_id',p_execution,'portal_path','/os/tasks');
 INSERT INTO dpg_agent_private.rehearsal_command_receipts(connection_id,request_id,execution_id,employee_id,operation,input,result) VALUES(conn,req,p_execution,actor,'create_task_batch',p_input,payload);
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.create_rehearsal_task_batch(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.create_rehearsal_task_batch(uuid,text,uuid,jsonb) TO dpg_agent_metadata;