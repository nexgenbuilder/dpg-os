-- Candidate, not applied. Scoped reads, then a human-authenticated atomic revision save.
CREATE FUNCTION dpg_agent_private.read_workforce_hours_source(p_key uuid,p_digest text,p_days uuid[],p_projects uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='America/Los_Angeles' AS $$
DECLARE rows jsonb; closed jsonb; projects jsonb; payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['workforce.read','finance.read','projects.read']) IS NULL THEN RETURN NULL; END IF;
 IF cardinality(p_days) IS NULL OR cardinality(p_days) NOT BETWEEN 1 AND 100 OR (SELECT count(DISTINCT x) FROM unnest(p_days) x)<>cardinality(p_days)
 OR cardinality(p_projects) IS NULL OR cardinality(p_projects)>2000 THEN RAISE EXCEPTION 'Invalid hours selection'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]'::jsonb) INTO rows FROM public.workforce_current_days d WHERE d.id=ANY(p_days);
 SELECT coalesce(jsonb_agg(d.id ORDER BY d.id),'[]'::jsonb) INTO closed FROM public.workforce_current_days d WHERE d.id=ANY(p_days)
 AND EXISTS(SELECT 1 FROM public.workforce_period_closes c WHERE d.work_date BETWEEN c.period_start AND c.period_end);
 SELECT coalesce(jsonb_agg(p.id ORDER BY p.id),'[]'::jsonb) INTO projects FROM public.projects p
 WHERE p.id=ANY(p_projects) OR EXISTS(SELECT 1 FROM jsonb_array_elements(rows) d CROSS JOIN LATERAL jsonb_array_elements(d->'allocations') a WHERE a->>'project_id'=p.id::text);
 payload:=jsonb_build_object('days',rows,'closed_day_ids',closed,'project_ids',projects,'as_of_date',current_date);
 IF octet_length(payload::text)>2000000 THEN RAISE EXCEPTION 'Hours snapshot too large'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_workforce_hours_source(uuid,text,uuid[],uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_workforce_hours_source(uuid,text,uuid[],uuid[]) TO dpg_agent_metadata;

CREATE FUNCTION public.save_reviewed_workforce_hours(_plan jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE item jsonb; before_day jsonb; actual_day jsonb; day_id_value uuid; seen uuid[]:=ARRAY[]::uuid[]; n integer; saved integer;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'Timekeeping requires read committed isolation'; END IF;
 IF jsonb_typeof(_plan) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid reviewed hours plan'; END IF;
 n:=jsonb_array_length(_plan);
 IF n NOT BETWEEN 1 AND 100 OR octet_length(_plan::text)>2000000 THEN RAISE EXCEPTION 'Review 1 to 100 workdays'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(1471039271,43);
 FOR item IN SELECT value FROM jsonb_array_elements(_plan) ORDER BY value->'before'->>'id' LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR NOT (item ?& ARRAY['before','allocations','reason']) OR (SELECT count(*) FROM jsonb_object_keys(item))<>3
  OR jsonb_typeof(item->'reason') IS DISTINCT FROM 'string' OR char_length(btrim(item->>'reason')) NOT BETWEEN 1 AND 500
  OR jsonb_typeof(item->'allocations') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid reviewed day'; END IF;
  before_day:=item->'before';day_id_value:=(before_day->>'id')::uuid;
  IF day_id_value IS NULL OR day_id_value=ANY(seen) THEN RAISE EXCEPTION 'Duplicate or missing workday'; END IF;
  seen:=array_append(seen,day_id_value);
  PERFORM d.id FROM public.workforce_days d WHERE d.id=day_id_value FOR UPDATE;
  SELECT to_jsonb(d) INTO actual_day FROM public.workforce_current_days d WHERE d.id=day_id_value;
  IF actual_day IS NULL OR actual_day IS DISTINCT FROM before_day THEN RAISE EXCEPTION 'Workday changed; refresh the entire plan'; END IF;
  IF (actual_day->>'work_date')::date>(clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date
  OR jsonb_array_length(actual_day->'allocations')=0
  OR jsonb_array_length(item->'allocations') NOT BETWEEN 1 AND 20
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(item->'allocations') a WHERE a->>'actual_minutes' IS NULL)
  OR actual_day->'allocations'=item->'allocations' THEN RAISE EXCEPTION 'Review a complete changed, noncancelled workday through today'; END IF;
  IF EXISTS(SELECT 1 FROM public.workforce_period_closes c WHERE (actual_day->>'work_date')::date BETWEEN c.period_start AND c.period_end)
  THEN RAISE EXCEPTION 'Closed timekeeping period'; END IF;
 END LOOP;
 -- Existing revision triggers enforce authorization, complete allocations, immutable original evidence, project existence and date rules.
 INSERT INTO public.workforce_day_revisions(day_id,revision,expected_original_actual_minutes,allocations,reason)
 SELECT (v->'before'->>'id')::uuid,(v->'before'->>'revision')::integer+1,(v->'before'->>'original_actual_minutes')::integer,v->'allocations',btrim(v->>'reason')
 FROM jsonb_array_elements(_plan) v ORDER BY v->'before'->>'id';
 GET DIAGNOSTICS saved=ROW_COUNT;
 IF saved<>n THEN RAISE EXCEPTION 'Incomplete reviewed hours save'; END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_reviewed_workforce_hours(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_reviewed_workforce_hours(jsonb) TO authenticated;
