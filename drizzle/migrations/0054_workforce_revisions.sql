-- Append-only complete-day revisions. Parent rows preserve original rates and hours.
CREATE TABLE public.workforce_day_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 day_id uuid NOT NULL REFERENCES public.workforce_days(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK(revision>0),
 expected_original_actual_minutes integer,
 allocations jsonb NOT NULL CHECK(jsonb_typeof(allocations)='array' AND jsonb_array_length(allocations)<=20),
 reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 1 AND 500),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(day_id,revision)
);
ALTER TABLE public.workforce_day_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_day_revisions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workforce_day_revisions TO authenticated;
GRANT INSERT(day_id,revision,expected_original_actual_minutes,allocations,reason) ON public.workforce_day_revisions TO authenticated;
CREATE POLICY workforce_revision_read ON public.workforce_day_revisions FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_revision_insert ON public.workforce_day_revisions FOR INSERT TO authenticated
 WITH CHECK(created_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
-- Row locks must also be available for confirmed days. The existing immutable
-- guard_workforce_day trigger still rejects every direct update of a confirmed
-- row; a_guard_revised_workforce_day additionally rejects updates of revised days.
ALTER POLICY workforce_days_confirm ON public.workforce_days
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_workforce_revision() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE original public.workforce_days%ROWTYPE;
 prev public.workforce_day_revisions%ROWTYPE;
 entry jsonb;
 planned integer:=0; worked integer:=0; confirmed integer:=0; n integer;
 prior_confirmed boolean; p uuid; seen text[]:=ARRAY[]::text[]; project_key text;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 -- Shares the parent row lock with legacy confirmation; revision checks occur after locking.
 SELECT * INTO original FROM public.workforce_days WHERE id=NEW.day_id FOR UPDATE;
 IF NOT FOUND OR original.actual_minutes IS DISTINCT FROM NEW.expected_original_actual_minutes THEN RAISE EXCEPTION 'Day changed; refresh and review'; END IF;
 SELECT * INTO prev FROM public.workforce_day_revisions WHERE day_id=NEW.day_id ORDER BY revision DESC LIMIT 1;
 IF NEW.revision<>coalesce(prev.revision,0)+1 THEN RAISE EXCEPTION 'Day revision changed; refresh and review'; END IF;
 prior_confirmed:=CASE WHEN prev.revision IS NULL THEN original.actual_minutes IS NOT NULL
 ELSE jsonb_array_length(prev.allocations)>0 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(prev.allocations) x WHERE x->>'actual_minutes' IS NULL) END;
 IF jsonb_typeof(NEW.allocations) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.allocations)>20
 OR octet_length(NEW.allocations::text)>16000 THEN RAISE EXCEPTION 'Invalid allocations'; END IF;
 n:=jsonb_array_length(NEW.allocations);
 IF n=0 AND prior_confirmed THEN RAISE EXCEPTION 'Correct confirmed hours explicitly; do not cancel confirmed work'; END IF;
 IF n>0 AND NOT prior_confirmed AND NOT EXISTS(SELECT 1 FROM public.workforce_employees WHERE id=original.employee_id AND is_active)
 AND (original.work_date>(clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date OR EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.allocations) x WHERE x->>'actual_minutes' IS NULL))
 THEN RAISE EXCEPTION 'Inactive employee cannot receive a new pending schedule'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(NEW.allocations) LOOP
  IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR NOT (entry ?& ARRAY['project_id','scheduled_minutes','actual_minutes'])
  OR (SELECT count(*) FROM jsonb_object_keys(entry))<>3
  OR jsonb_typeof(entry->'scheduled_minutes') IS DISTINCT FROM 'number' OR coalesce(entry->>'scheduled_minutes','') !~ '^[0-9]{1,4}$'
  OR (entry->'actual_minutes'<>'null'::jsonb AND (jsonb_typeof(entry->'actual_minutes') IS DISTINCT FROM 'number' OR coalesce(entry->>'actual_minutes','') !~ '^[0-9]{1,4}$'))
  OR jsonb_typeof(entry->'project_id') NOT IN ('null','string') THEN RAISE EXCEPTION 'Invalid allocation fields'; END IF;
  IF (entry->>'scheduled_minutes')::integer>1440 OR coalesce((entry->>'actual_minutes')::integer,0)>1440
  OR ((entry->>'scheduled_minutes')::integer=0 AND coalesce((entry->>'actual_minutes')::integer,0)=0) THEN RAISE EXCEPTION 'Invalid allocation duration'; END IF;
  p:=(entry->>'project_id')::uuid; project_key:=coalesce(p::text,'company');
  IF project_key=ANY(seen) THEN RAISE EXCEPTION 'Combine duplicate project allocations'; END IF;
  seen:=array_append(seen,project_key);
  IF p IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=p) THEN RAISE EXCEPTION 'Project unavailable'; END IF;
  planned:=planned+(entry->>'scheduled_minutes')::integer;
  IF entry->>'actual_minutes' IS NOT NULL THEN confirmed:=confirmed+1; worked:=worked+(entry->>'actual_minutes')::integer; END IF;
 END LOOP;
 IF planned>1440 OR worked>1440 OR (n>0 AND confirmed=0 AND planned=0) OR confirmed NOT IN (0,n)
 OR (prior_confirmed AND confirmed<>n)
 OR (confirmed>0 AND original.work_date>(clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date)
 THEN RAISE EXCEPTION 'Confirm the complete day and keep scheduled and actual totals within 24 hours'; END IF;
 NEW.created_by:=auth.uid(); NEW.created_at:=clock_timestamp(); NEW.reason:=btrim(NEW.reason);RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_workforce_revision() FROM PUBLIC,anon;
CREATE TRIGGER guard_workforce_revision BEFORE INSERT ON public.workforce_day_revisions FOR EACH ROW EXECUTE FUNCTION public.guard_workforce_revision();
--> statement-breakpoint
CREATE FUNCTION public.guard_revised_workforce_day() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.workforce_day_revisions WHERE day_id=OLD.id)
 THEN RAISE EXCEPTION 'Use the revised day confirmation workflow'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_revised_workforce_day() FROM PUBLIC,anon;
CREATE TRIGGER a_guard_revised_workforce_day BEFORE UPDATE ON public.workforce_days FOR EACH ROW EXECUTE FUNCTION public.guard_revised_workforce_day();
--> statement-breakpoint
-- PostgreSQL 15+: both views obey the underlying finance-only RLS.
CREATE VIEW public.workforce_current_days WITH (security_invoker=true) AS
 SELECT d.id,d.employee_id,d.work_date,d.hourly_rate_cents,d.burden_bps,
 d.actual_minutes AS original_actual_minutes,coalesce(r.revision,0) AS revision,
 CASE WHEN r.revision IS NULL THEN jsonb_build_array(jsonb_build_object('project_id',d.project_id,'scheduled_minutes',d.scheduled_minutes,'actual_minutes',d.actual_minutes))
 ELSE r.allocations END AS allocations
 FROM public.workforce_days d LEFT JOIN LATERAL
 (SELECT revision,allocations FROM public.workforce_day_revisions WHERE day_id=d.id ORDER BY revision DESC LIMIT 1) r ON true;
CREATE VIEW public.workforce_current_allocations WITH (security_invoker=true) AS
 SELECT d.id::text||':'||a.ordinality::text AS id,d.id AS day_id,d.employee_id,d.work_date,
 (a.value->>'project_id')::uuid AS project_id,(a.value->>'scheduled_minutes')::integer AS scheduled_minutes,
 (a.value->>'actual_minutes')::integer AS actual_minutes,d.hourly_rate_cents,d.burden_bps
 FROM public.workforce_current_days d CROSS JOIN LATERAL jsonb_array_elements(d.allocations) WITH ORDINALITY a(value,ordinality);
REVOKE ALL ON public.workforce_current_days,public.workforce_current_allocations FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workforce_current_days,public.workforce_current_allocations TO authenticated;
