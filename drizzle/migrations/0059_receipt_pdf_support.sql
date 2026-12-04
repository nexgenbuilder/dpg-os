-- Candidate: PDF receipt support. Do not enable before provider, bucket,
-- browser and native DB acceptance. Existing image policy is unchanged.
CREATE TABLE public.receipt_pdf_release (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.receipt_pdf_release(singleton,enabled) VALUES(true,false);
ALTER TABLE public.receipt_pdf_release ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receipt_pdf_release FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.receipt_pdf_release TO authenticated;
CREATE POLICY receipt_pdf_release_read ON public.receipt_pdf_release FOR SELECT TO authenticated USING(true);
--> statement-breakpoint
ALTER TABLE public.expense_receipt_drafts DROP CONSTRAINT expense_receipt_drafts_source_mime_check;
ALTER TABLE public.expense_receipt_drafts ADD CONSTRAINT expense_receipt_drafts_source_mime_check CHECK(source_mime IN ('image/jpeg','image/png','image/webp','application/pdf'));
CREATE POLICY expense_receipt_pdf_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='expense-receipts' AND (storage.foldername(name))[1]=auth.uid()::text
 AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{64}[.]pdf$'
 AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 AND EXISTS(SELECT 1 FROM public.receipt_pdf_release WHERE singleton AND enabled));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.validate_expense_receipt() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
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
 IF NEW.storage_path NOT IN (NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.jpg',NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.png',NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.webp',NEW.created_by::text||'/'||NEW.expense_id::text||'/'||NEW.sha256||'.pdf') THEN RAISE EXCEPTION 'Invalid receipt path'; END IF;
 IF right(NEW.storage_path,4)='.pdf' AND NOT EXISTS(SELECT 1 FROM public.receipt_pdf_release WHERE singleton AND enabled) THEN RAISE EXCEPTION 'PDF receipt posting disabled'; END IF;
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
CREATE OR REPLACE FUNCTION public.guard_posted_receipt_draft() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d public.expense_receipt_drafts%ROWTYPE; suffix text;
BEGIN
 SELECT * INTO d FROM public.expense_receipt_drafts WHERE id=NEW.expense_id AND owner_id=auth.uid() FOR UPDATE;
 IF FOUND THEN
  suffix:=CASE d.source_mime WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' WHEN 'application/pdf' THEN '.pdf' ELSE '.webp' END;
  IF d.archived OR NEW.sha256 IS DISTINCT FROM d.source_sha256 OR right(NEW.storage_path,length(suffix))<>suffix THEN
   RAISE EXCEPTION 'Saved receipt original changed or draft archived';
  END IF;
 END IF;
 RETURN NEW;
END $$;
