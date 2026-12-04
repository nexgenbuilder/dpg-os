-- Persist fully reconciled intake allocations alongside the reviewed draft.
ALTER TABLE public.expense_receipt_drafts ADD COLUMN intake_assignments jsonb;
GRANT INSERT(intake_assignments),UPDATE(intake_assignments) ON public.expense_receipt_drafts TO authenticated;
CREATE FUNCTION public.guard_intake_assignments() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.intake_assignments IS NULL THEN RETURN NEW; END IF;
 IF NEW.project_id IS NOT NULL OR NOT NEW.attribution_chosen THEN RAISE EXCEPTION 'Split attribution must replace the whole-expense choice'; END IF;
 -- The UI clears assignments on line edits; the saved revision and full review
 -- are rechecked at posting. Identical reassignment after editing is allowed.
 PERFORM public.calculate_receipt_project_totals(NEW.review,NEW.intake_assignments);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.intake_assignments) a WHERE a->>'project_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects p WHERE p.id=(a->>'project_id')::uuid))
 THEN RAISE EXCEPTION 'Allocation project unavailable'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_intake_assignments() FROM PUBLIC,anon;
CREATE TRIGGER guard_intake_assignments BEFORE INSERT OR UPDATE ON public.expense_receipt_drafts FOR EACH ROW EXECUTE FUNCTION public.guard_intake_assignments();
--> statement-breakpoint
CREATE OR REPLACE VIEW public.expense_receipt_draft_queue WITH (security_invoker=true) AS
 SELECT d.id,d.owner_id,d.source_sha256,d.source_mime,d.source_size,d.review,d.project_id,d.attribution_chosen,d.category,d.revision,d.archived,d.created_at,d.updated_at,
 CASE WHEN EXISTS(SELECT 1 FROM public.expense_receipts r WHERE r.expense_id=d.id OR r.sha256=d.source_sha256)
 THEN 'posted' WHEN d.archived THEN 'archived' ELSE 'draft' END AS status,
 EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='expense-receipts'
 AND o.name=d.owner_id::text||'/'||d.id::text||'/'||d.source_sha256||
 CASE d.source_mime WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' WHEN 'application/pdf' THEN '.pdf' ELSE '.webp' END) AS original_retained,
 d.intake_assignments
 FROM public.expense_receipt_drafts d;
REVOKE ALL ON public.expense_receipt_draft_queue FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_receipt_draft_queue TO authenticated;
--> statement-breakpoint
-- A new split expense and its first publication succeed or roll back together.
-- Retry verifies the original immutable revision, never publishes a new plan.
CREATE FUNCTION public.post_reviewed_split_expense(_id uuid,_path text,_sha256 text,_review jsonb,_category text,_duplicate_ack boolean,_assignments jsonb,_draft_revision integer)
 RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d public.expense_receipt_drafts%ROWTYPE; plan uuid; result uuid;
 vendor_key text:=lower(regexp_replace(btrim(_review->>'vendor'),'[[:space:]]+',' ','g'));
 purchase_date date:=(_review->>'date')::date; receipt_amount numeric:=(_review->>'total')::numeric;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.receipt_allocation_release WHERE singleton AND enabled) THEN RAISE EXCEPTION 'Split posting disabled pending reporting acceptance'; END IF;
 IF _draft_revision IS NULL OR _draft_revision<1 THEN RAISE EXCEPTION 'Save the reviewed split draft first'; END IF;
 PERFORM public.calculate_receipt_project_totals(_review,_assignments);
 -- Match the existing posting RPC purchase-key lock ordering.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(coalesce(vendor_key,'')||'|'||purchase_date::text||'|'||receipt_amount::numeric(12,2)::text,0));
 IF EXISTS(SELECT 1 FROM public.expense_receipts WHERE expense_id=_id) THEN
  result:=public.post_reviewed_expense(_id,_path,_sha256,_review,NULL,btrim(_category),_duplicate_ack);
  IF NOT EXISTS(SELECT 1 FROM public.expense_receipt_allocation_plans p JOIN public.expense_allocation_publications a ON a.plan_id=p.id
   WHERE p.expense_id=_id AND p.revision=1 AND p.assignments=_assignments AND p.created_by=auth.uid() AND p.note='Reviewed at initial receipt posting')
  THEN RAISE EXCEPTION 'Existing expense does not match the original split publication'; END IF;
  RETURN result;
 END IF;
 SELECT * INTO d FROM public.expense_receipt_drafts WHERE id=_id AND owner_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR d.archived OR d.revision<>_draft_revision OR d.source_sha256 IS DISTINCT FROM _sha256
 OR d.review IS DISTINCT FROM _review OR d.intake_assignments IS DISTINCT FROM _assignments OR d.project_id IS NOT NULL
 OR NOT d.attribution_chosen OR btrim(d.category) IS DISTINCT FROM btrim(_category)
 THEN RAISE EXCEPTION 'Split draft changed; save and review the current revision'; END IF;
 result:=public.post_reviewed_expense(_id,_path,_sha256,_review,NULL,btrim(_category),_duplicate_ack);
 INSERT INTO public.expense_receipt_allocation_plans(expense_id,revision,expected_project_id,assignments,note)
 VALUES(_id,1,NULL,_assignments,'Reviewed at initial receipt posting') RETURNING id INTO plan;
 INSERT INTO public.expense_allocation_publications(expense_id,plan_id) VALUES(_id,plan);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.post_reviewed_split_expense(uuid,text,text,jsonb,text,boolean,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.post_reviewed_split_expense(uuid,text,text,jsonb,text,boolean,jsonb,integer) TO authenticated;

--> statement-breakpoint
-- Even the legacy single-project RPC must not silently discard a saved split.
-- Deferral allows the new split RPC to insert its publication in the same
-- transaction before the receipt's commit-time invariant is checked.
CREATE FUNCTION public.guard_initial_split_publication() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d public.expense_receipt_drafts%ROWTYPE;
BEGIN
 SELECT * INTO d FROM public.expense_receipt_drafts WHERE id=NEW.expense_id AND owner_id=NEW.created_by;
 IF FOUND AND d.intake_assignments IS NOT NULL THEN
  IF d.review IS DISTINCT FROM NEW.reviewed OR NOT EXISTS(
   SELECT 1 FROM public.expense_receipt_allocation_plans p
   JOIN public.expense_allocation_publications a ON a.plan_id=p.id
   WHERE p.expense_id=NEW.expense_id AND p.revision=1 AND p.assignments=d.intake_assignments
   AND p.created_by=NEW.created_by AND p.note='Reviewed at initial receipt posting')
  THEN RAISE EXCEPTION 'Saved split draft requires its matching initial publication; save a new attribution before posting'; END IF;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.guard_initial_split_publication() FROM PUBLIC,anon;
CREATE CONSTRAINT TRIGGER guard_initial_split_publication AFTER INSERT ON public.expense_receipts
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.guard_initial_split_publication();
