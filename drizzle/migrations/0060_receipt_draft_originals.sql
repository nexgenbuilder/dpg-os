-- Restrictive policy supplements the original permissive policies, so another
-- permissive SELECT policy cannot expose an unposted original in this bucket.
CREATE POLICY expense_receipt_original_privacy ON storage.objects AS RESTRICTIVE FOR SELECT TO public
 USING(bucket_id IS DISTINCT FROM 'expense-receipts' OR
 (auth.uid() IS NOT NULL AND public.can_write('finance')
 AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 AND ((storage.foldername(name))[1]=auth.uid()::text
 OR EXISTS(SELECT 1 FROM public.expense_receipts r WHERE r.storage_path=storage.objects.name))));
--> statement-breakpoint
-- Presence is derived from actual object metadata, never a client flag.
-- Existing 0046 columns stay in the same order for CREATE OR REPLACE VIEW.
CREATE OR REPLACE VIEW public.expense_receipt_draft_queue WITH (security_invoker=true) AS
 SELECT d.*,CASE WHEN EXISTS(SELECT 1 FROM public.expense_receipts r WHERE r.expense_id=d.id OR r.sha256=d.source_sha256)
 THEN 'posted' WHEN d.archived THEN 'archived' ELSE 'draft' END AS status,
 EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='expense-receipts'
 AND o.name=d.owner_id::text||'/'||d.id::text||'/'||d.source_sha256||
 CASE d.source_mime WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' WHEN 'application/pdf' THEN '.pdf' ELSE '.webp' END) AS original_retained
 FROM public.expense_receipt_drafts d;
REVOKE ALL ON public.expense_receipt_draft_queue FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_receipt_draft_queue TO authenticated;
