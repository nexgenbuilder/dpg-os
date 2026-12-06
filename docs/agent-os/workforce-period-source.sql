-- Owner-only rehearsal candidate. Same latest-effective day view as the portal.
-- Fixed read only; never use a service role or impersonate an authenticated caller.
CREATE FUNCTION dpg_agent_private.read_workforce_period_source(p_key uuid,p_digest text,p_start date,p_end date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='UTC' AS $$
DECLARE n integer; day_rows jsonb; employee_labels jsonb; project_labels jsonb; payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['workforce.read','finance.read','projects.read']) IS NULL THEN RETURN NULL; END IF;
 IF p_start IS NULL OR p_end IS NULL OR p_end-p_start NOT BETWEEN 0 AND 30 THEN RAISE EXCEPTION 'Invalid period'; END IF;
 SELECT count(*)::integer,coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.work_date,d.employee_id,d.id),'[]'::jsonb)
 INTO n,day_rows FROM (SELECT id,employee_id,work_date,hourly_rate_cents,burden_bps,allocations FROM public.workforce_current_days
 WHERE work_date BETWEEN p_start AND p_end ORDER BY work_date,employee_id,id LIMIT 2001) d;
 IF n>2000 OR octet_length(day_rows::text)>4000000 THEN RAISE EXCEPTION 'Period too large for complete snapshot'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.full_name) ORDER BY w.id),'[]'::jsonb)
 INTO employee_labels FROM public.workforce_employees w WHERE w.id IN (SELECT (j->>'employee_id')::uuid FROM jsonb_array_elements(day_rows) j);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) ORDER BY p.id),'[]'::jsonb)
 INTO project_labels FROM public.projects p WHERE p.id IN
 (SELECT (a->>'project_id')::uuid FROM jsonb_array_elements(day_rows) j CROSS JOIN LATERAL jsonb_array_elements(j->'allocations') a);
 payload:=jsonb_build_object('days',day_rows,'employees',employee_labels,'projects',project_labels,'as_of_date',current_date,'generated_at',statement_timestamp());
 IF octet_length(payload::text)>4000000 THEN RAISE EXCEPTION 'Period too large for complete snapshot'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_workforce_period_source(uuid,text,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_workforce_period_source(uuid,text,date,date) TO dpg_agent_metadata;
