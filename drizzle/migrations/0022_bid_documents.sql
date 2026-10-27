CREATE TABLE public.bid_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  kind text NOT NULL DEFAULT 'OTHER' CHECK (kind IN ('PLAN','SURVEY','QUOTE','SITE_NOTES','CUSTOMER','OTHER')),
  content_text text CHECK (content_text IS NULL OR char_length(content_text) <= 100000),
  storage_path text,
  mime_type text,
  size_bytes bigint,
  archived boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bid_documents_estimate_idx ON public.bid_documents(estimate_id) WHERE NOT archived;
GRANT SELECT, INSERT, UPDATE ON public.bid_documents TO authenticated;
GRANT ALL ON public.bid_documents TO service_role;
ALTER TABLE public.bid_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bid docs readable by estimators" ON public.bid_documents FOR SELECT TO authenticated USING (public.can_write('estimating'));
CREATE POLICY "bid docs insert" ON public.bid_documents FOR INSERT TO authenticated WITH CHECK (public.can_write('estimating'));
CREATE POLICY "bid docs update" ON public.bid_documents FOR UPDATE TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER bid_documents_updated BEFORE UPDATE ON public.bid_documents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "bid doc files read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'bid-documents' AND public.can_write('estimating'));
CREATE POLICY "bid doc files upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'bid-documents' AND public.can_write('estimating'));