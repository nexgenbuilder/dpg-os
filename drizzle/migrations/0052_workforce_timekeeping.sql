-- Workforce timekeeping, not payroll disbursement. One project assignment per employee/day in v1.
CREATE TABLE public.workforce_employees (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL CHECK(char_length(btrim(full_name)) BETWEEN 1 AND 160),
 hourly_rate_cents integer NOT NULL CHECK(hourly_rate_cents BETWEEN 0 AND 1000000),
 burden_bps integer NOT NULL DEFAULT 0 CHECK(burden_bps BETWEEN 0 AND 10000),
 is_active boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE public.workforce_days (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL REFERENCES public.workforce_employees(id) ON DELETE RESTRICT,
 work_date date NOT NULL,
 project_id uuid REFERENCES public.projects(id) ON DELETE RESTRICT,
 scheduled_minutes integer NOT NULL CHECK(scheduled_minutes BETWEEN 1 AND 1440),
 hourly_rate_cents integer NOT NULL CHECK(hourly_rate_cents BETWEEN 0 AND 1000000),
 burden_bps integer NOT NULL CHECK(burden_bps BETWEEN 0 AND 10000),
 actual_minutes integer CHECK(actual_minutes BETWEEN 0 AND 1440),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 confirmed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
 confirmed_at timestamptz,
 UNIQUE(employee_id,work_date),
 CHECK((actual_minutes IS NULL AND confirmed_by IS NULL AND confirmed_at IS NULL) OR
 (actual_minutes IS NOT NULL AND confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))
);
CREATE INDEX workforce_days_project_date ON public.workforce_days(project_id,work_date);
--> statement-breakpoint
ALTER TABLE public.workforce_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workforce_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_employees,public.workforce_days FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workforce_employees,public.workforce_days TO authenticated;
GRANT INSERT(full_name,hourly_rate_cents,burden_bps) ON public.workforce_employees TO authenticated;
GRANT UPDATE(is_active,hourly_rate_cents,burden_bps,full_name) ON public.workforce_employees TO authenticated;
GRANT INSERT(employee_id,work_date,project_id,scheduled_minutes) ON public.workforce_days TO authenticated;
GRANT UPDATE(actual_minutes) ON public.workforce_days TO authenticated;
CREATE POLICY workforce_employees_read ON public.workforce_employees FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_employees_insert ON public.workforce_employees FOR INSERT TO authenticated
 WITH CHECK(created_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_employees_update ON public.workforce_employees FOR UPDATE TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active))
 WITH CHECK(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_days_read ON public.workforce_days FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_days_insert ON public.workforce_days FOR INSERT TO authenticated
 WITH CHECK(created_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_days_confirm ON public.workforce_days FOR UPDATE TO authenticated
 USING(actual_minutes IS NULL AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active))
 WITH CHECK(confirmed_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_workforce_day() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE worker public.workforce_employees%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF TG_OP='INSERT' THEN
  SELECT * INTO worker FROM public.workforce_employees WHERE id=NEW.employee_id FOR SHARE;
  IF NOT FOUND OR NOT worker.is_active THEN RAISE EXCEPTION 'Choose an active employee'; END IF;
  NEW.hourly_rate_cents:=worker.hourly_rate_cents;
  NEW.burden_bps:=worker.burden_bps;
  NEW.created_by:=auth.uid();
  NEW.actual_minutes:=NULL; NEW.confirmed_by:=NULL; NEW.confirmed_at:=NULL;
  RETURN NEW;
 END IF;
 IF OLD.actual_minutes IS NOT NULL OR NEW.actual_minutes IS NULL OR NEW.work_date>(clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date
 THEN RAISE EXCEPTION 'Only unconfirmed assignments through today can be confirmed'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.employee_id IS DISTINCT FROM OLD.employee_id OR NEW.work_date IS DISTINCT FROM OLD.work_date
 OR NEW.project_id IS DISTINCT FROM OLD.project_id OR NEW.scheduled_minutes IS DISTINCT FROM OLD.scheduled_minutes
 OR NEW.hourly_rate_cents IS DISTINCT FROM OLD.hourly_rate_cents OR NEW.burden_bps IS DISTINCT FROM OLD.burden_bps
 OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN RAISE EXCEPTION 'Assignment is immutable'; END IF;
 NEW.confirmed_by:=auth.uid();NEW.confirmed_at:=clock_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_workforce_day() FROM PUBLIC,anon;
CREATE TRIGGER guard_workforce_day BEFORE INSERT OR UPDATE ON public.workforce_days FOR EACH ROW EXECUTE FUNCTION public.guard_workforce_day();
--> statement-breakpoint
CREATE FUNCTION public.schedule_workforce_day(_employees uuid[],_date date,_project_id uuid,_minutes integer)
 RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF cardinality(_employees) IS NULL OR cardinality(_employees) NOT BETWEEN 1 AND 100 OR
  (SELECT count(DISTINCT x) FROM unnest(_employees) x)<>cardinality(_employees) OR _date IS NULL OR _minutes IS NULL OR _minutes NOT BETWEEN 1 AND 1440
 THEN RAISE EXCEPTION 'Invalid scheduling selection'; END IF;
 INSERT INTO public.workforce_days(employee_id,work_date,project_id,scheduled_minutes)
 SELECT x,_date,_project_id,_minutes FROM unnest(_employees) x ORDER BY x;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>cardinality(_employees) THEN RAISE EXCEPTION 'Schedule changed'; END IF;
 RETURN n;
END $$;
CREATE FUNCTION public.confirm_workforce_days(_ids uuid[],_minutes integer DEFAULT NULL)
 RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF cardinality(_ids) IS NULL OR cardinality(_ids) NOT BETWEEN 1 AND 100 OR
 (SELECT count(DISTINCT x) FROM unnest(_ids) x)<>cardinality(_ids) OR (_minutes IS NOT NULL AND _minutes NOT BETWEEN 0 AND 1440)
 THEN RAISE EXCEPTION 'Invalid confirmation selection'; END IF;
 UPDATE public.workforce_days SET actual_minutes=coalesce(_minutes,scheduled_minutes)
 WHERE id=ANY(_ids) AND actual_minutes IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>cardinality(_ids) THEN RAISE EXCEPTION 'Some assignments were already confirmed or unavailable; nothing changed'; END IF;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.schedule_workforce_day(uuid[],date,uuid,integer),public.confirm_workforce_days(uuid[],integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.schedule_workforce_day(uuid[],date,uuid,integer),public.confirm_workforce_days(uuid[],integer) TO authenticated;
