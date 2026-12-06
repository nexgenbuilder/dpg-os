-- Candidate owner-only schedule snapshot. No scheduling or payroll mutation.
CREATE FUNCTION dpg_agent_private.read_workforce_schedule_source(p_key uuid,p_digest text,p_employees uuid[],p_dates date[],p_project uuid,p_minutes integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='America/Los_Angeles' AS $$
DECLARE workers jsonb; target jsonb; existing jsonb; closed jsonb; payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['workforce.read','finance.read','projects.read']) IS NULL THEN RETURN NULL; END IF;
 IF cardinality(p_employees) IS NULL OR cardinality(p_employees) NOT BETWEEN 1 AND 100 OR (SELECT count(DISTINCT x) FROM unnest(p_employees) x)<>cardinality(p_employees)
 OR cardinality(p_dates) IS NULL OR cardinality(p_dates) NOT BETWEEN 1 AND 7 OR (SELECT count(DISTINCT x) FROM unnest(p_dates) x)<>cardinality(p_dates)
 OR EXISTS(SELECT 1 FROM unnest(p_dates) x WHERE NOT isfinite(x))
 OR (SELECT max(x)-min(x) FROM unnest(p_dates) x)>6 OR p_minutes IS NULL OR p_minutes NOT BETWEEN 1 AND 1440 THEN RAISE EXCEPTION 'Invalid schedule selection'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',w.id,'name',w.full_name,'is_active',w.is_active,'hourly_rate_cents',w.hourly_rate_cents,'burden_bps',w.burden_bps) ORDER BY w.id),'[]'::jsonb)
 INTO workers FROM public.workforce_employees w WHERE w.id=ANY(p_employees);
 SELECT jsonb_build_object('id',p.id,'name',p.name) INTO target FROM public.projects p WHERE p.id=p_project;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'employee_id',d.employee_id,'work_date',d.work_date,'revision',d.revision,'state',
 CASE WHEN jsonb_array_length(d.allocations)=0 THEN 'cancelled' WHEN EXISTS(SELECT 1 FROM jsonb_array_elements(d.allocations) a WHERE a->>'actual_minutes' IS NULL) THEN 'pending' ELSE 'confirmed' END) ORDER BY d.employee_id,d.work_date),'[]'::jsonb)
 INTO existing FROM public.workforce_current_days d WHERE d.employee_id=ANY(p_employees) AND d.work_date=ANY(p_dates);
 SELECT coalesce(jsonb_agg(x ORDER BY x),'[]'::jsonb) INTO closed FROM unnest(p_dates) x
 WHERE EXISTS(SELECT 1 FROM public.workforce_period_closes c WHERE x BETWEEN c.period_start AND c.period_end);
 payload:=jsonb_build_object('employees',workers,'project',target,'existing_days',existing,'closed_dates',closed,'as_of_date',current_date,'generated_at',statement_timestamp());
 IF octet_length(payload::text)>1000000 THEN RAISE EXCEPTION 'Schedule snapshot too large'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_workforce_schedule_source(uuid,text,uuid[],date[],uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_workforce_schedule_source(uuid,text,uuid[],date[],uuid,integer) TO dpg_agent_metadata;
