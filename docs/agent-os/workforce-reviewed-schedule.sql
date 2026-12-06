-- Candidate migration: human-authorized scheduling using the existing invoker API.
-- No operator credential, new privilege, service-role write or auth impersonation.
CREATE FUNCTION public.save_reviewed_workforce_schedule(_employees uuid[],_dates date[],_project_id uuid,_minutes integer,_rates jsonb,_project_name text)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE actual_rates jsonb; actual_project_name text; expected integer; saved integer;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'Timekeeping requires read committed isolation'; END IF;
 IF cardinality(_employees) IS NULL OR cardinality(_employees) NOT BETWEEN 1 AND 100
 OR (SELECT count(DISTINCT x) FROM unnest(_employees) x)<>cardinality(_employees)
 OR cardinality(_dates) IS NULL OR cardinality(_dates) NOT BETWEEN 1 AND 7
 OR (SELECT count(DISTINCT x) FROM unnest(_dates) x)<>cardinality(_dates)
 OR EXISTS(SELECT 1 FROM unnest(_dates) x WHERE NOT isfinite(x))
 OR (SELECT max(x)-min(x) FROM unnest(_dates) x)>6
 OR _minutes IS NULL OR _minutes NOT BETWEEN 1 AND 1440
 OR jsonb_typeof(_rates) IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'Invalid reviewed schedule'; END IF;
 IF jsonb_array_length(_rates)<>cardinality(_employees) OR octet_length(_rates::text)>65536
 THEN RAISE EXCEPTION 'Review rates for every selected employee'; END IF;
 -- Same boundary and lock ordering as existing timekeeping statement triggers.
 PERFORM pg_catalog.pg_advisory_xact_lock(1471039271,43);
 IF EXISTS(SELECT 1 FROM unnest(_dates) x WHERE x<(clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date)
 THEN RAISE EXCEPTION 'Past dates require manual review'; END IF;
 IF EXISTS(SELECT 1 FROM public.workforce_period_closes c WHERE EXISTS(SELECT 1 FROM unnest(_dates) x WHERE x BETWEEN c.period_start AND c.period_end))
 THEN RAISE EXCEPTION 'A selected date belongs to a closed timekeeping period'; END IF;
 IF EXISTS(SELECT 1 FROM public.workforce_days d WHERE d.employee_id=ANY(_employees) AND d.work_date=ANY(_dates))
 THEN RAISE EXCEPTION 'Existing assignment; refresh the entire plan'; END IF;
 -- Hold the reviewed roster rates until the existing insert trigger snapshots them.
 PERFORM w.id FROM public.workforce_employees w WHERE w.id=ANY(_employees) ORDER BY w.id FOR SHARE;
 SELECT coalesce(jsonb_agg(jsonb_build_object('employee_id',w.id,'hourly_rate_cents',w.hourly_rate_cents,'burden_bps',w.burden_bps) ORDER BY w.id),'[]'::jsonb)
 INTO actual_rates FROM public.workforce_employees w WHERE w.id=ANY(_employees) AND w.is_active;
 IF jsonb_array_length(actual_rates)<>cardinality(_employees) OR actual_rates IS DISTINCT FROM _rates
 THEN RAISE EXCEPTION 'Roster or reviewed rates changed; generate a new plan'; END IF;
 IF _project_id IS NULL THEN
  IF _project_name IS NOT NULL THEN RAISE EXCEPTION 'Inconsistent project selection'; END IF;
 ELSE
  SELECT p.name INTO actual_project_name FROM public.projects p WHERE p.id=_project_id;
  IF NOT FOUND OR actual_project_name IS DISTINCT FROM _project_name THEN RAISE EXCEPTION 'Project changed or unavailable'; END IF;
 END IF;
 expected:=cardinality(_employees)*cardinality(_dates);
 saved:=public.schedule_workforce_week(_employees,_dates,_project_id,_minutes);
 IF saved IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Incomplete reviewed schedule'; END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_reviewed_workforce_schedule(uuid[],date[],uuid,integer,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_reviewed_workforce_schedule(uuid[],date[],uuid,integer,jsonb,text) TO authenticated;
