-- Weekly scheduling is one invoker transaction, not seven independent writes.
CREATE FUNCTION public.schedule_workforce_week(_employees uuid[],_dates date[],_project_id uuid,_minutes integer)
 RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n integer; expected integer;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF cardinality(_employees) IS NULL OR cardinality(_employees) NOT BETWEEN 1 AND 100
 OR (SELECT count(DISTINCT x) FROM unnest(_employees) x)<>cardinality(_employees)
 OR cardinality(_dates) IS NULL OR cardinality(_dates) NOT BETWEEN 1 AND 7
 OR (SELECT count(DISTINCT x) FROM unnest(_dates) x)<>cardinality(_dates)
 OR (SELECT max(x)-min(x) FROM unnest(_dates) x)>6
 OR _minutes IS NULL OR _minutes NOT BETWEEN 1 AND 1440
 THEN RAISE EXCEPTION 'Invalid weekly schedule selection'; END IF;
 expected:=cardinality(_employees)*cardinality(_dates);
 -- No ON CONFLICT skip: a conflicting day must roll back the whole batch.
 INSERT INTO public.workforce_days(employee_id,work_date,project_id,scheduled_minutes)
 SELECT e,d,_project_id,_minutes FROM unnest(_employees) e CROSS JOIN unnest(_dates) d ORDER BY e,d;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>expected THEN RAISE EXCEPTION 'Incomplete weekly schedule'; END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.schedule_workforce_week(uuid[],date[],uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.schedule_workforce_week(uuid[],date[],uuid,integer) TO authenticated;
