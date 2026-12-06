-- Candidate read-only project labor intelligence. Never exposes the raw estimate snapshot to the external agent.
CREATE FUNCTION dpg_agent_private.read_project_labor_source(p_key uuid,p_digest text,p_project uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE target jsonb; baseline jsonb; labor jsonb; n integer; changes integer; payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['workforce.read','finance.read','projects.read','estimating.read']) IS NULL THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('id',p.id,'name',p.name,'project_code',p.project_code) INTO target FROM public.projects p WHERE p.id=p_project;
 IF target IS NULL THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('id',b.id,'version_id',b.version_id,'selling_price',b.selling_price,'snapshot',jsonb_build_object('scopes',b.snapshot->'scopes','lines',b.snapshot->'lines','factors',b.snapshot->'factors'))
 INTO baseline FROM public.project_original_budgets b WHERE b.project_id=p_project;
 SELECT count(*)::integer,coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]'::jsonb)
 INTO n,labor FROM (SELECT id,project_id,scheduled_minutes,actual_minutes,hourly_rate_cents,burden_bps FROM public.workforce_current_allocations WHERE project_id=p_project ORDER BY id LIMIT 10001) d;
 IF n>10000 THEN RAISE EXCEPTION 'Project labor snapshot exceeds supported limit'; END IF;
 SELECT count(*)::integer INTO changes FROM public.change_orders WHERE project_id=p_project AND status::text='APPROVED';
 payload:=jsonb_build_object('project',target,'budget',baseline,'allocations',labor,'approved_change_count',changes,'generated_at',statement_timestamp());
 IF octet_length(payload::text)>4000000 THEN RAISE EXCEPTION 'Project labor snapshot too large'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_project_labor_source(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_project_labor_source(uuid,text,uuid) TO dpg_agent_metadata;
