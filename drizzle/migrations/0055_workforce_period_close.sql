-- Closed timekeeping evidence, not a statutory payroll run or payment authorization.
CREATE TABLE public.workforce_period_closes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 period_start date NOT NULL,
 period_end date NOT NULL,
 reviewed_days jsonb NOT NULL CHECK(jsonb_typeof(reviewed_days)='array'),
 review_note text NOT NULL CHECK(char_length(btrim(review_note)) BETWEEN 1 AND 500),
 closed_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 closed_at timestamptz NOT NULL DEFAULT now(),
 CHECK(period_end-period_start BETWEEN 0 AND 30),
 EXCLUDE USING gist (daterange(period_start,period_end,'[]') WITH &&)
);
ALTER TABLE public.workforce_period_closes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_period_closes FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workforce_period_closes TO authenticated;
GRANT INSERT(period_start,period_end,reviewed_days,review_note) ON public.workforce_period_closes TO authenticated;
CREATE POLICY workforce_close_read ON public.workforce_period_closes FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_close_insert ON public.workforce_period_closes FOR INSERT TO authenticated
 WITH CHECK(closed_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
-- Serialize timekeeping mutations and closure BEFORE acquiring row locks.
-- READ COMMITTED is required for the volatile trigger's post-lock fresh reads.
CREATE FUNCTION public.lock_workforce_close_boundary() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'Timekeeping requires read committed isolation'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(1471039271,43);
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.lock_workforce_close_boundary() FROM PUBLIC,anon;
CREATE TRIGGER a_workforce_close_boundary BEFORE INSERT OR UPDATE ON public.workforce_days FOR EACH STATEMENT EXECUTE FUNCTION public.lock_workforce_close_boundary();
CREATE TRIGGER a_workforce_revision_boundary BEFORE INSERT ON public.workforce_day_revisions FOR EACH STATEMENT EXECUTE FUNCTION public.lock_workforce_close_boundary();
CREATE TRIGGER a_workforce_period_boundary BEFORE INSERT ON public.workforce_period_closes FOR EACH STATEMENT EXECUTE FUNCTION public.lock_workforce_close_boundary();
--> statement-breakpoint
CREATE FUNCTION public.guard_workforce_closed_date() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d date;
BEGIN
 IF TG_TABLE_NAME='workforce_days' THEN d:=NEW.work_date;
 ELSE SELECT work_date INTO d FROM public.workforce_days WHERE id=NEW.day_id;
 END IF;
 IF EXISTS(SELECT 1 FROM public.workforce_period_closes WHERE d BETWEEN period_start AND period_end)
 THEN RAISE EXCEPTION 'Workday belongs to a closed timekeeping period'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_workforce_closed_date() FROM PUBLIC,anon;
CREATE TRIGGER a_closed_workforce_day BEFORE INSERT OR UPDATE ON public.workforce_days FOR EACH ROW EXECUTE FUNCTION public.guard_workforce_closed_date();
CREATE TRIGGER a_closed_workforce_revision BEFORE INSERT ON public.workforce_day_revisions FOR EACH ROW EXECUTE FUNCTION public.guard_workforce_closed_date();
--> statement-breakpoint
CREATE FUNCTION public.read_workforce_period_snapshot(_start date,_end date)
 RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb; n integer;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF _start IS NULL OR _end IS NULL OR _end-_start NOT BETWEEN 0 AND 30 THEN RAISE EXCEPTION 'Invalid period'; END IF;
 SELECT count(*)::integer,coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]'::jsonb)
 INTO n,result FROM (SELECT * FROM public.workforce_current_days WHERE work_date BETWEEN _start AND _end ORDER BY id LIMIT 2001) d;
 IF n>2000 OR octet_length(result::text)>4000000 THEN RAISE EXCEPTION 'Period too large for complete snapshot'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.read_workforce_period_snapshot(date,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.read_workforce_period_snapshot(date,date) TO authenticated;
--> statement-breakpoint
CREATE FUNCTION public.guard_workforce_period_close() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE fresh jsonb;
BEGIN
 IF NEW.period_end >= (clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date THEN RAISE EXCEPTION 'Only ended periods can close'; END IF;
 fresh:=public.read_workforce_period_snapshot(NEW.period_start,NEW.period_end);
 IF jsonb_array_length(fresh)=0 OR fresh IS DISTINCT FROM NEW.reviewed_days THEN RAISE EXCEPTION 'Period changed or has no recorded days; refresh and review'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(fresh) d CROSS JOIN LATERAL jsonb_array_elements(d->'allocations') a WHERE a->>'actual_minutes' IS NULL)
 THEN RAISE EXCEPTION 'Confirm all recorded workdays first'; END IF;
 NEW.reviewed_days:=fresh;NEW.closed_by:=auth.uid();NEW.closed_at:=clock_timestamp();NEW.review_note:=btrim(NEW.review_note);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_workforce_period_close() FROM PUBLIC,anon;
CREATE TRIGGER guard_workforce_period_close BEFORE INSERT ON public.workforce_period_closes FOR EACH ROW EXECUTE FUNCTION public.guard_workforce_period_close();
--> statement-breakpoint
-- Evidence links are append-only and unique across closes. Never create or modify
-- an expense. Capture the reviewed amount/attribution and flag subsequent drift.
CREATE TABLE public.workforce_period_expense_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 period_id uuid NOT NULL REFERENCES public.workforce_period_closes(id) ON DELETE RESTRICT,
 expense_id uuid NOT NULL UNIQUE REFERENCES public.expenses(id) ON DELETE RESTRICT,
 reviewed_expense jsonb NOT NULL CHECK(jsonb_typeof(reviewed_expense)='object'),
 note text NOT NULL CHECK(char_length(btrim(note)) BETWEEN 1 AND 500),
 linked_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 linked_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.workforce_period_expense_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workforce_period_expense_links FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.workforce_period_expense_links TO authenticated;
GRANT INSERT(period_id,expense_id,reviewed_expense,note) ON public.workforce_period_expense_links TO authenticated;
CREATE POLICY workforce_expense_link_read ON public.workforce_period_expense_links FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY workforce_expense_link_insert ON public.workforce_period_expense_links FOR INSERT TO authenticated
 WITH CHECK(linked_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_workforce_expense_link() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE e public.expenses%ROWTYPE; fresh jsonb; p public.workforce_period_closes%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 SELECT * INTO p FROM public.workforce_period_closes WHERE id=NEW.period_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Closed period unavailable'; END IF;
 SELECT * INTO e FROM public.expenses WHERE id=NEW.expense_id FOR SHARE;
 IF NOT FOUND OR e.amount IS NULL OR e.amount<=0 OR e.expense_date<p.period_start OR e.expense_date>(clock_timestamp() AT TIME ZONE 'America/Los_Angeles')::date
 THEN RAISE EXCEPTION 'Choose a recorded positive payroll-related expense'; END IF;
 fresh:=jsonb_build_object('id',e.id,'vendor',e.vendor,'category',e.category,'amount',e.amount,'expense_date',e.expense_date,'project_id',e.project_id);
 IF fresh IS DISTINCT FROM NEW.reviewed_expense THEN RAISE EXCEPTION 'Expense changed; refresh and review'; END IF;
 NEW.reviewed_expense:=fresh;NEW.linked_by:=auth.uid();NEW.linked_at:=clock_timestamp();NEW.note:=btrim(NEW.note);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_workforce_expense_link() FROM PUBLIC,anon;
CREATE TRIGGER guard_workforce_expense_link BEFORE INSERT ON public.workforce_period_expense_links FOR EACH ROW EXECUTE FUNCTION public.guard_workforce_expense_link();
