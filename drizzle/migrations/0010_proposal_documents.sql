CREATE TABLE public.proposal_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid,
  estimate_id uuid NOT NULL REFERENCES public.estimates(id),
  version_id uuid NOT NULL REFERENCES public.estimate_versions(id),
  template text NOT NULL DEFAULT 'luxury',
  status text NOT NULL DEFAULT 'GENERATED',
  storage_path text NOT NULL UNIQUE,
  sha256 text NOT NULL,
  byte_size integer NOT NULL DEFAULT 0,
  page_count integer NOT NULL DEFAULT 0,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.proposal_documents.organization_id IS 'Reserved for future tenant isolation; single-tenant today.';
CREATE INDEX proposal_documents_version_idx ON public.proposal_documents(version_id, created_at DESC);
GRANT SELECT, INSERT ON public.proposal_documents TO authenticated;
GRANT ALL ON public.proposal_documents TO service_role;
ALTER TABLE public.proposal_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Estimating writers read proposal documents" ON public.proposal_documents
  FOR SELECT TO authenticated USING (public.can_write('estimating') OR public.is_admin());
CREATE POLICY "Estimating writers create proposal documents" ON public.proposal_documents
  FOR INSERT TO authenticated WITH CHECK ((public.can_write('estimating') OR public.is_admin()) AND created_by = auth.uid());
CREATE POLICY "Estimating writers read proposal files" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'proposal-documents' AND (public.can_write('estimating') OR public.is_admin()));
CREATE POLICY "Estimating writers upload proposal files" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'proposal-documents' AND (public.can_write('estimating') OR public.is_admin()));