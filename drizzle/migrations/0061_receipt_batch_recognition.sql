-- Separate batch recognition release; disabled until provider/cost acceptance.
CREATE TABLE public.receipt_batch_recognition_release (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.receipt_batch_recognition_release(singleton,enabled) VALUES(true,false);
ALTER TABLE public.receipt_batch_recognition_release ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receipt_batch_recognition_release FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.receipt_batch_recognition_release TO authenticated;
CREATE POLICY receipt_batch_release_read ON public.receipt_batch_recognition_release FOR SELECT TO authenticated USING(true);
--> statement-breakpoint
-- A reservation is consumed even on provider failure or lost response.
-- No authenticated role can erase or refund a reservation.
CREATE TABLE public.receipt_recognition_attempts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 draft_id uuid NOT NULL REFERENCES public.expense_receipt_drafts(id) ON DELETE RESTRICT,
 draft_revision integer NOT NULL CHECK(draft_revision>0),
 reserved_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX receipt_recognition_owner_day ON public.receipt_recognition_attempts(owner_id,reserved_at);
CREATE INDEX receipt_recognition_draft ON public.receipt_recognition_attempts(draft_id,reserved_at DESC);
ALTER TABLE public.receipt_recognition_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receipt_recognition_attempts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.receipt_recognition_attempts TO authenticated;
GRANT INSERT(draft_id,draft_revision) ON public.receipt_recognition_attempts TO authenticated;
CREATE POLICY receipt_recognition_read ON public.receipt_recognition_attempts FOR SELECT TO authenticated
 USING(owner_id=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY receipt_recognition_insert ON public.receipt_recognition_attempts FOR INSERT TO authenticated
 WITH CHECK(owner_id=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_receipt_recognition_attempt() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d public.expense_receipt_drafts%ROWTYPE; t timestamptz; day_start timestamptz;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.receipt_batch_recognition_release WHERE singleton AND enabled)
 THEN RAISE EXCEPTION 'Batch recognition disabled'; END IF;
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'Recognition requires read committed isolation'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,498461));
 SELECT * INTO d FROM public.expense_receipt_drafts WHERE id=NEW.draft_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR d.archived OR d.revision<>NEW.draft_revision OR d.review IS DISTINCT FROM '{"vendor":null,"date":null,"receiptNumber":null,"currency":null,"items":[{"description":"","sku":null,"quantity":null,"unit":null,"unitPrice":null,"lineTotal":null}],"subtotal":null,"tax":null,"discount":null,"otherCharges":null,"total":null,"warnings":[]}'::jsonb
 THEN RAISE EXCEPTION 'Only an unchanged blank draft can be recognized'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.expense_receipt_draft_queue WHERE id=d.id AND status='draft' AND original_retained)
 THEN RAISE EXCEPTION 'Retained original unavailable'; END IF;
 t:=clock_timestamp(); day_start:=date_trunc('day',t AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
 IF (SELECT count(*) FROM public.receipt_recognition_attempts WHERE owner_id=auth.uid() AND reserved_at>=day_start)>=20
 THEN RAISE EXCEPTION 'Daily batch recognition attempt limit reached'; END IF;
 IF (SELECT count(*) FROM public.receipt_recognition_attempts WHERE draft_id=d.id)>=3
 THEN RAISE EXCEPTION 'Draft attempt limit reached; use manual review'; END IF;
 IF EXISTS(SELECT 1 FROM public.receipt_recognition_attempts WHERE draft_id=d.id AND reserved_at>t-interval '3 minutes')
 THEN RAISE EXCEPTION 'Previous attempt may still be running; wait before retrying'; END IF;
 NEW.owner_id:=auth.uid(); NEW.reserved_at:=t; RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_receipt_recognition_attempt() FROM PUBLIC,anon;
CREATE TRIGGER guard_receipt_recognition_attempt BEFORE INSERT ON public.receipt_recognition_attempts FOR EACH ROW EXECUTE FUNCTION public.guard_receipt_recognition_attempt();
