-- Candidate migration 0029: integrate after Sprint 6.2 migrations 0026–0028.
-- Provision the private expense-receipts bucket through the Storage API/dashboard
-- (4 MB limit, JPEG/PNG/WebP only); do not manipulate storage object rows directly.
CREATE TABLE public.expense_receipts (
 expense_id uuid PRIMARY KEY REFERENCES public.expenses(id) ON DELETE RESTRICT,
 storage_path text NOT NULL UNIQUE CHECK (char_length(storage_path) BETWEEN 1 AND 250),
 sha256 text NOT NULL UNIQUE CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 reviewed jsonb NOT NULL CHECK (jsonb_typeof(reviewed)='object'),
 duplicate_acknowledged boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX expense_receipt_vendor_number_unique ON public.expense_receipts
 (lower(regexp_replace(btrim(reviewed->>'vendor'),'[[:space:]]+',' ','g')),lower(btrim(reviewed->>'receiptNumber')))
 WHERE nullif(btrim(reviewed->>'receiptNumber'),'') IS NOT NULL;
--> statement-breakpoint
ALTER TABLE public.expense_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expense_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.expense_receipts TO authenticated;
CREATE POLICY expense_receipts_read ON public.expense_receipts FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY expense_receipts_insert ON public.expense_receipts FOR INSERT TO authenticated
 WITH CHECK(created_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE POLICY expense_receipt_files_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='expense-receipts' AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY expense_receipt_files_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='expense-receipts' AND (storage.foldername(name))[1]=auth.uid()::text
 AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{64}[.](jpg|png|webp)$'
 AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.validate_expense_receipt() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 d jsonb:=NEW.reviewed;
 item jsonb;
 line_sum numeric:=0;
 e public.expenses%ROWTYPE;
 money_pattern text:='^-?[0-9]{1,9}([.][0-9]{1,2})?$';
 k text;
BEGIN
 IF auth.uid() IS NULL OR NEW.created_by IS DISTINCT FROM auth.uid() OR NOT COALESCE(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF NEW.storage_path NOT IN (NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.jpg',NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.png',NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.webp') THEN RAISE EXCEPTION 'Invalid receipt path'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='expense-receipts' AND name=NEW.storage_path) THEN RAISE EXCEPTION 'Original receipt unavailable'; END IF;
 IF d->>'currency' IS DISTINCT FROM 'USD' OR coalesce(length(btrim(d->>'vendor')),0) NOT BETWEEN 1 AND 500
 OR coalesce(d->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 OR (d->>'date')::date > (now() AT TIME ZONE 'America/Los_Angeles')::date
 OR length(coalesce(d->>'receiptNumber',''))>500 OR jsonb_typeof(d->'items') IS DISTINCT FROM 'array'
 OR octet_length(d::text)>300000 THEN RAISE EXCEPTION 'Invalid reviewed receipt'; END IF;
 IF jsonb_array_length(d->'items') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Review every receipt line'; END IF;
 FOREACH k IN ARRAY ARRAY['tax','discount','otherCharges','total'] LOOP
   IF coalesce(d->>k,'') !~ money_pattern THEN RAISE EXCEPTION 'Confirm receipt totals'; END IF;
 END LOOP;
 IF (d->>'total')::numeric<=0 OR (d->>'discount')::numeric<0 THEN RAISE EXCEPTION 'Invalid total or discount'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(d->'items') LOOP
   IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR coalesce(length(btrim(item->>'description')),0) NOT BETWEEN 1 AND 500
   OR coalesce(item->>'lineTotal','') !~ money_pattern
   OR length(coalesce(item->>'sku',''))>500 OR length(coalesce(item->>'unit',''))>500
   OR (item->>'quantity' IS NOT NULL AND (item->>'quantity') !~ '^[0-9]{1,9}([.][0-9]{1,6})?$')
   OR (item->>'unitPrice' IS NOT NULL AND (item->>'unitPrice') !~ money_pattern)
   THEN RAISE EXCEPTION 'Invalid receipt item'; END IF;
   line_sum:=line_sum+(item->>'lineTotal')::numeric;
 END LOOP;
 IF d->>'subtotal' IS NOT NULL AND ((d->>'subtotal') !~ money_pattern OR (d->>'subtotal')::numeric<>line_sum) THEN RAISE EXCEPTION 'Subtotal mismatch'; END IF;
 IF line_sum+(d->>'tax')::numeric-(d->>'discount')::numeric+(d->>'otherCharges')::numeric<>(d->>'total')::numeric THEN RAISE EXCEPTION 'Receipt total does not reconcile'; END IF;
 SELECT * INTO e FROM public.expenses WHERE id=NEW.expense_id;
 IF NOT FOUND OR e.vendor IS DISTINCT FROM btrim(d->>'vendor') OR e.expense_date IS DISTINCT FROM (d->>'date')::date
 OR e.amount IS DISTINCT FROM (d->>'total')::numeric OR e.entered_by IS DISTINCT FROM NEW.created_by
 OR e.receipt_url IS DISTINCT FROM 'receipt-private:'||NEW.storage_path THEN RAISE EXCEPTION 'Expense and reviewed receipt mismatch'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.validate_expense_receipt() FROM PUBLIC,anon;
CREATE TRIGGER validate_expense_receipt BEFORE INSERT ON public.expense_receipts FOR EACH ROW EXECUTE FUNCTION public.validate_expense_receipt();
--> statement-breakpoint
-- Core evidence fields on a posted receipt cannot drift from the immutable review.
-- Attribution may still be corrected using the existing expense permissions.
CREATE FUNCTION public.guard_posted_receipt_expense() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF OLD.receipt_url LIKE 'receipt-private:%' THEN
   IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Posted receipt expenses require an audited correction workflow'; END IF;
   IF NEW.id IS DISTINCT FROM OLD.id OR NEW.amount IS DISTINCT FROM OLD.amount OR NEW.vendor IS DISTINCT FROM OLD.vendor OR NEW.expense_date IS DISTINCT FROM OLD.expense_date OR NEW.receipt_url IS DISTINCT FROM OLD.receipt_url OR NEW.entered_by IS DISTINCT FROM OLD.entered_by THEN RAISE EXCEPTION 'Posted receipt evidence cannot be overwritten'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_posted_receipt_expense() FROM PUBLIC,anon;
CREATE TRIGGER guard_posted_receipt_expense BEFORE UPDATE OR DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.guard_posted_receipt_expense();
--> statement-breakpoint
CREATE FUNCTION public.post_reviewed_expense(_id uuid,_path text,_sha256 text,_review jsonb,_project_id uuid,_category text,_duplicate_ack boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid();
 existing public.expense_receipts%ROWTYPE;
 vendor_key text:=lower(regexp_replace(btrim(_review->>'vendor'),'[[:space:]]+',' ','g'));
 receipt_amount numeric:=(_review->>'total')::numeric;
 purchase_date date:=(_review->>'date')::date;
BEGIN
 IF actor IS NULL OR NOT COALESCE(public.can_write('finance'),false) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF coalesce(length(btrim(_category)),0) NOT BETWEEN 1 AND 100 OR _id IS NULL OR _duplicate_ack IS NULL THEN RAISE EXCEPTION 'Choose an expense category'; END IF;
 IF _project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=_project_id) THEN RAISE EXCEPTION 'Selected project unavailable'; END IF;
 -- Serializes same purchase-key submissions through this RPC. Exact hashes and
 -- vendor receipt numbers also have unique constraints, independent of this lock.
 PERFORM pg_advisory_xact_lock(hashtextextended(coalesce(vendor_key,'')||'|'||purchase_date::text||'|'||receipt_amount::numeric(12,2)::text,0));
 SELECT * INTO existing FROM public.expense_receipts WHERE expense_id=_id;
 IF FOUND THEN
   IF existing.created_by=actor AND existing.sha256=_sha256 AND existing.storage_path=_path AND existing.reviewed=_review
     AND EXISTS(SELECT 1 FROM public.expenses WHERE id=_id AND project_id IS NOT DISTINCT FROM _project_id AND category=btrim(_category)) THEN RETURN _id; END IF;
   RAISE EXCEPTION 'Expense ID already used; open the saved record before retrying';
 END IF;
 IF EXISTS(SELECT 1 FROM public.expense_receipts WHERE sha256=_sha256) THEN RAISE EXCEPTION 'This original receipt is already posted'; END IF;
 IF NOT _duplicate_ack AND EXISTS(SELECT 1 FROM public.expenses WHERE lower(regexp_replace(btrim(vendor),'[[:space:]]+',' ','g'))=vendor_key AND expense_date=purchase_date AND expenses.amount=receipt_amount) THEN
   RAISE EXCEPTION 'A similar vendor/date/amount expense exists; review it before acknowledging a distinct purchase';
 END IF;
 INSERT INTO public.expenses(id,vendor,category,amount,expense_date,project_id,receipt_url,description,entered_by)
 VALUES(_id,btrim(_review->>'vendor'),btrim(_category),receipt_amount,purchase_date,_project_id,'receipt-private:'||_path,'Reviewed itemized receipt',actor);
 INSERT INTO public.expense_receipts(expense_id,storage_path,sha256,reviewed,duplicate_acknowledged,created_by)
 VALUES(_id,_path,_sha256,_review,_duplicate_ack,actor);
 INSERT INTO public.audit_events(actor_id,action,record_type,record_id,record_label,new_value)
 VALUES(actor,'POST_REVIEWED_EXPENSE','expense',_id,btrim(_review->>'vendor'),jsonb_build_object('amount',receipt_amount,'project_id',_project_id,'category',btrim(_category),'sha256',_sha256,'duplicate_acknowledged',_duplicate_ack)::text);
 RETURN _id;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.post_reviewed_expense(uuid,text,text,jsonb,uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.post_reviewed_expense(uuid,text,text,jsonb,uuid,text,boolean) TO authenticated;
