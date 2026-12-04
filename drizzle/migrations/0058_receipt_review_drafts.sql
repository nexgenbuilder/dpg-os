-- Personal, unposted receipt review drafts. Original image is not stored here.
CREATE TABLE public.expense_receipt_drafts (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 source_mime text NOT NULL CHECK(source_mime IN ('image/jpeg','image/png','image/webp')),
 source_size integer NOT NULL CHECK(source_size BETWEEN 12 AND 4194304),
 review jsonb NOT NULL CHECK(jsonb_typeof(review)='object' AND octet_length(review::text)<=300000),
 project_id uuid REFERENCES public.projects(id) ON DELETE RESTRICT,
 attribution_chosen boolean NOT NULL DEFAULT false CHECK(attribution_chosen OR project_id IS NULL),
 category text NOT NULL DEFAULT '' CHECK(char_length(category)<=100),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 archived boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expense_receipt_drafts_owner_recent ON public.expense_receipt_drafts(owner_id,archived,updated_at DESC,id);
ALTER TABLE public.expense_receipt_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expense_receipt_drafts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_receipt_drafts TO authenticated;
GRANT INSERT(id,source_sha256,source_mime,source_size,review,project_id,attribution_chosen,category) ON public.expense_receipt_drafts TO authenticated;
GRANT UPDATE(review,project_id,attribution_chosen,category,revision,archived) ON public.expense_receipt_drafts TO authenticated;
CREATE POLICY receipt_draft_read ON public.expense_receipt_drafts FOR SELECT TO authenticated
 USING(owner_id=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY receipt_draft_insert ON public.expense_receipt_drafts FOR INSERT TO authenticated
 WITH CHECK(owner_id=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY receipt_draft_update ON public.expense_receipt_drafts FOR UPDATE TO authenticated
 USING(owner_id=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active))
 WITH CHECK(owner_id=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_receipt_draft() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NEW.owner_id IS DISTINCT FROM auth.uid() OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF EXISTS(SELECT 1 FROM public.expenses WHERE id=NEW.id) OR EXISTS(SELECT 1 FROM public.expense_receipts WHERE expense_id=NEW.id OR sha256=NEW.source_sha256)
 THEN RAISE EXCEPTION 'Receipt already posted; open the original expense'; END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.archived OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Draft changed or archived; reload'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id OR NEW.source_sha256 IS DISTINCT FROM OLD.source_sha256 OR NEW.source_mime IS DISTINCT FROM OLD.source_mime OR NEW.source_size IS DISTINCT FROM OLD.source_size OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN RAISE EXCEPTION 'Original draft identity cannot change'; END IF;
 ELSE NEW.revision:=1;NEW.archived:=false; END IF;
 IF jsonb_typeof(NEW.review->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.review->'items')>200
 THEN RAISE EXCEPTION 'Invalid draft items'; END IF;
 IF NEW.project_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=NEW.project_id) THEN RAISE EXCEPTION 'Project unavailable'; END IF;
 NEW.updated_at:=clock_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_receipt_draft() FROM PUBLIC,anon;
CREATE TRIGGER guard_receipt_draft BEFORE INSERT OR UPDATE ON public.expense_receipt_drafts FOR EACH ROW EXECUTE FUNCTION public.guard_receipt_draft();
--> statement-breakpoint
-- A draft is a separate workflow, never a cost. Status follows posted evidence,
-- even when the post response was lost. No expense mutation is performed here.
CREATE VIEW public.expense_receipt_draft_queue WITH (security_invoker=true) AS
 SELECT d.*,CASE WHEN EXISTS(SELECT 1 FROM public.expense_receipts r WHERE r.expense_id=d.id OR r.sha256=d.source_sha256)
 THEN 'posted' WHEN d.archived THEN 'archived' ELSE 'draft' END AS status
 FROM public.expense_receipt_drafts d;
REVOKE ALL ON public.expense_receipt_draft_queue FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_receipt_draft_queue TO authenticated;

--> statement-breakpoint
-- Also check the saved fingerprint at the database posting boundary for an
-- employee's own resumed draft. The existing receipt validation still checks
-- the original storage path, totals, actor and expense.
CREATE FUNCTION public.guard_posted_receipt_draft() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d public.expense_receipt_drafts%ROWTYPE; suffix text;
BEGIN
 SELECT * INTO d FROM public.expense_receipt_drafts WHERE id=NEW.expense_id AND owner_id=auth.uid() FOR UPDATE;
 IF FOUND THEN
  suffix:=CASE d.source_mime WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' ELSE '.webp' END;
  IF d.archived OR NEW.sha256 IS DISTINCT FROM d.source_sha256 OR right(NEW.storage_path,length(suffix))<>suffix THEN
   RAISE EXCEPTION 'Saved receipt original changed or draft archived';
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_posted_receipt_draft() FROM PUBLIC,anon;
CREATE TRIGGER a_guard_posted_receipt_draft BEFORE INSERT ON public.expense_receipts FOR EACH ROW EXECUTE FUNCTION public.guard_posted_receipt_draft();
