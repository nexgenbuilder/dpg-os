-- Owner-only staging search and priorities; fixed projections, no dynamic SQL.
CREATE FUNCTION dpg_agent_private.search_rehearsal_records(p_key uuid,p_digest text,p_query text,p_module text,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE needle text:=lower(btrim(p_query)); sections jsonb; payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY[]::text[]) IS NULL THEN RETURN NULL; END IF;
 IF needle IS NULL OR length(needle) NOT BETWEEN 2 AND 150 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 OR p_module IS NULL OR p_module NOT IN ('all','customers','opportunities','projects','invoices','estimates','materials','workforce','tasks') THEN RAISE EXCEPTION 'Invalid search parameters'; END IF;
 SELECT coalesce(jsonb_agg(module ORDER BY module),'[]'::jsonb) INTO sections FROM (VALUES ('customers','crm.read'),('opportunities','crm.read'),('projects','projects.read'),('invoices','finance.read'),('estimates','estimating.read'),('materials','materials.read'),('workforce','workforce.read'),('tasks','work.read')) v(module,scope) WHERE dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY[scope]) IS NOT NULL;
 IF p_module<>'all' AND NOT sections ? p_module THEN RETURN jsonb_build_object('status','scope_denied','module',p_module,'available_modules',sections); END IF;
 WITH matches AS (
 SELECT 'customers'::text AS module,id,concat_ws(' ',first_name,last_name) AS label,null::text AS code,null::text AS status,CASE WHEN id::text=needle OR lower(null::text)=needle THEN 0 WHEN lower(concat_ws(' ',first_name,last_name))=needle THEN 1 ELSE 2 END AS rank FROM public.contacts WHERE sections ? 'customers' AND (p_module='all' OR p_module='customers') AND (id::text=needle OR position(needle in lower(concat_ws(' ',first_name,last_name,email,city)))>0)
 UNION ALL
 SELECT 'opportunities'::text AS module,id,name AS label,opportunity_code AS code,stage::text AS status,CASE WHEN id::text=needle OR lower(opportunity_code)=needle THEN 0 WHEN lower(name)=needle THEN 1 ELSE 2 END AS rank FROM public.opportunities WHERE sections ? 'opportunities' AND (p_module='all' OR p_module='opportunities') AND (id::text=needle OR position(needle in lower(concat_ws(' ',name,opportunity_code,city)))>0)
 UNION ALL
 SELECT 'projects'::text AS module,id,name AS label,project_code AS code,status::text AS status,CASE WHEN id::text=needle OR lower(project_code)=needle THEN 0 WHEN lower(name)=needle THEN 1 ELSE 2 END AS rank FROM public.projects WHERE sections ? 'projects' AND (p_module='all' OR p_module='projects') AND (id::text=needle OR position(needle in lower(concat_ws(' ',name,project_code,city)))>0)
 UNION ALL
 SELECT 'invoices'::text AS module,id,invoice_number AS label,invoice_number AS code,status::text AS status,CASE WHEN id::text=needle OR lower(invoice_number)=needle THEN 0 WHEN lower(invoice_number)=needle THEN 1 ELSE 2 END AS rank FROM public.invoices WHERE sections ? 'invoices' AND (p_module='all' OR p_module='invoices') AND (id::text=needle OR position(needle in lower(concat_ws(' ',invoice_number,milestone)))>0)
 UNION ALL
 SELECT 'estimates'::text AS module,id,name AS label,estimate_code AS code,case when is_archived then 'archived' else 'active' end AS status,CASE WHEN id::text=needle OR lower(estimate_code)=needle THEN 0 WHEN lower(name)=needle THEN 1 ELSE 2 END AS rank FROM public.estimates WHERE sections ? 'estimates' AND (p_module='all' OR p_module='estimates') AND (id::text=needle OR position(needle in lower(concat_ws(' ',name,estimate_code)))>0)
 UNION ALL
 SELECT 'materials'::text AS module,id,name AS label,sku AS code,case when is_active then 'active' else 'inactive' end AS status,CASE WHEN id::text=needle OR lower(sku)=needle THEN 0 WHEN lower(name)=needle THEN 1 ELSE 2 END AS rank FROM public.materials WHERE sections ? 'materials' AND (p_module='all' OR p_module='materials') AND (id::text=needle OR position(needle in lower(concat_ws(' ',name,sku)))>0)
 UNION ALL
 SELECT 'workforce'::text AS module,id,full_name AS label,null::text AS code,case when is_active then 'active' else 'inactive' end AS status,CASE WHEN id::text=needle OR lower(null::text)=needle THEN 0 WHEN lower(full_name)=needle THEN 1 ELSE 2 END AS rank FROM public.workforce_employees WHERE sections ? 'workforce' AND (p_module='all' OR p_module='workforce') AND (id::text=needle OR position(needle in lower(full_name))>0)
 UNION ALL
 SELECT 'tasks'::text AS module,id,title AS label,null::text AS code,status::text AS status,CASE WHEN id::text=needle OR lower(null::text)=needle THEN 0 WHEN lower(title)=needle THEN 1 ELSE 2 END AS rank FROM public.tasks WHERE sections ? 'tasks' AND (p_module='all' OR p_module='tasks') AND (id::text=needle OR position(needle in lower(title))>0)
 ), page AS (SELECT module,id,label,code,status,rank FROM matches ORDER BY rank,module,label,id LIMIT 30 OFFSET p_offset)
 SELECT jsonb_build_object('status','ok','query',p_query,'available_modules',sections,'total',(SELECT count(*) FROM matches),'offset',p_offset,'has_more',(SELECT count(*) FROM matches)>p_offset+30,'records',coalesce((SELECT jsonb_agg(to_jsonb(page)-'rank' ORDER BY rank,module,label,id) FROM page),'[]'::jsonb)) INTO payload;
 RETURN payload||jsonb_build_object('data_source','seed','generated_at',statement_timestamp());
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.search_rehearsal_records(uuid,text,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.search_rehearsal_records(uuid,text,text,text,integer) TO dpg_agent_metadata;

CREATE FUNCTION dpg_agent_private.read_rehearsal_priorities(p_key uuid,p_digest text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE payload jsonb:='{}'; omitted text[]:=ARRAY[]::text[];
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY[]::text[]) IS NULL THEN RETURN NULL; END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['work.read']) IS NOT NULL THEN
 WITH x AS (SELECT id,title,priority,due_at,related_type,related_id FROM public.tasks WHERE due_at<statement_timestamp() AND completed_at IS NULL AND status::text NOT IN ('COMPLETED','CANCELLED'))
 SELECT payload||jsonb_build_object('overdue_tasks',jsonb_build_object('total',(SELECT count(*) FROM x),'records',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY due_at,id) FROM (SELECT * FROM x ORDER BY due_at,id LIMIT 10)t),'[]'::jsonb))) INTO payload;
 ELSE omitted:=array_append(omitted,'work.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['crm.read']) IS NOT NULL THEN
 WITH x AS (SELECT id,opportunity_code,name,stage,next_action,next_action_at FROM public.opportunities WHERE stage::text NOT IN ('WON','LOST') AND next_action_at<statement_timestamp())
 SELECT payload||jsonb_build_object('overdue_followups',jsonb_build_object('total',(SELECT count(*) FROM x),'records',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY next_action_at,id) FROM (SELECT * FROM x ORDER BY next_action_at,id LIMIT 10)t),'[]'::jsonb))) INTO payload;
 ELSE omitted:=array_append(omitted,'crm.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['projects.read']) IS NOT NULL THEN
 WITH x AS (SELECT id,project_code,name,status,progress,target_completion FROM public.projects WHERE target_completion<current_date AND status::text NOT IN ('COMPLETED','COMPLETE','CANCELLED'))
 SELECT payload||jsonb_build_object('past_target_projects',jsonb_build_object('total',(SELECT count(*) FROM x),'records',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY target_completion,id) FROM (SELECT * FROM x ORDER BY target_completion,id LIMIT 10)t),'[]'::jsonb))) INTO payload;
 ELSE omitted:=array_append(omitted,'projects.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['finance.read']) IS NOT NULL THEN
 WITH paid AS (SELECT invoice_id,sum(amount) AS collected FROM public.payments WHERE invoice_id IS NOT NULL GROUP BY invoice_id), x AS (SELECT i.id,i.invoice_number,i.project_id,i.due_date,i.total,coalesce(p.collected,0) AS collected,greatest(i.total-coalesce(p.collected,0),0) AS outstanding FROM public.invoices i LEFT JOIN paid p ON p.invoice_id=i.id WHERE i.status::text NOT IN ('DRAFT','VOID','PAID') AND i.due_date<current_date AND i.total>coalesce(p.collected,0))
 SELECT payload||jsonb_build_object('overdue_receivables',jsonb_build_object('total',(SELECT count(*) FROM x),'outstanding',(SELECT coalesce(sum(outstanding),0) FROM x),'records',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY due_date,id) FROM (SELECT * FROM x ORDER BY due_date,id LIMIT 10)t),'[]'::jsonb))) INTO payload;
 ELSE omitted:=array_append(omitted,'finance.read'); END IF;
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['workforce.read']) IS NOT NULL THEN
 WITH x AS (SELECT d.id,d.employee_id,w.full_name,d.project_id,d.work_date,d.scheduled_minutes FROM public.workforce_days d JOIN public.workforce_employees w ON w.id=d.employee_id WHERE d.work_date<current_date AND d.actual_minutes IS NULL AND d.scheduled_minutes>0)
 SELECT payload||jsonb_build_object('unconfirmed_past_workdays',jsonb_build_object('total',(SELECT count(*) FROM x),'scheduled_minutes',(SELECT coalesce(sum(scheduled_minutes),0) FROM x),'records',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY work_date,id) FROM (SELECT * FROM x ORDER BY work_date,id LIMIT 10)t),'[]'::jsonb))) INTO payload;
 ELSE omitted:=array_append(omitted,'workforce.read'); END IF;
 RETURN payload||jsonb_build_object('omitted_scopes',omitted,'detail_limit_per_category',10,'as_of_date',current_date,'generated_at',statement_timestamp(),'data_source','seed');
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_rehearsal_priorities(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_rehearsal_priorities(uuid,text) TO dpg_agent_metadata;