CREATE TABLE public.client_share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  document_type text NOT NULL CHECK (document_type IN ('estimate_proposal', 'contract', 'design_agreement', 'material_list', 'invoice')),
  estimate_version_id uuid REFERENCES public.estimate_versions(id) ON DELETE CASCADE,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE CASCADE,
  generated_document_id uuid,
  material_list_id uuid,
  recipient_name text,
  recipient_email text,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'viewed', 'approved', 'changes_requested', 'expired')),
  first_viewed_at timestamptz,
  last_viewed_at timestamptz,
  view_count integer NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_client_share_links_token ON public.client_share_links (token);
CREATE INDEX idx_client_share_links_version ON public.client_share_links (estimate_version_id);

GRANT SELECT, INSERT, UPDATE ON public.client_share_links TO authenticated;
GRANT ALL ON public.client_share_links TO service_role;

ALTER TABLE public.client_share_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can read client share links"
  ON public.client_share_links
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Team can create client share links"
  ON public.client_share_links
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Team can update client share links"
  ON public.client_share_links
  FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE TABLE public.document_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_link_id uuid NOT NULL REFERENCES public.client_share_links(id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  viewer_ip text,
  user_agent text
);

CREATE INDEX idx_document_views_share_link ON public.document_views (share_link_id, viewed_at DESC);

GRANT SELECT ON public.document_views TO authenticated;
GRANT ALL ON public.document_views TO service_role;

ALTER TABLE public.document_views ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can read document views"
  ON public.document_views
  FOR SELECT
  TO authenticated
  USING (true);

CREATE TABLE public.document_signatures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_link_id uuid NOT NULL REFERENCES public.client_share_links(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('approved', 'changes_requested')),
  signer_name text NOT NULL,
  signer_email text,
  signature_text text,
  comment text,
  resulting_version_id uuid REFERENCES public.estimate_versions(id) ON DELETE SET NULL,
  signed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_document_signatures_share_link ON public.document_signatures (share_link_id, signed_at DESC);

GRANT SELECT ON public.document_signatures TO authenticated;
GRANT ALL ON public.document_signatures TO service_role;

ALTER TABLE public.document_signatures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can read document signatures"
  ON public.document_signatures
  FOR SELECT
  TO authenticated
  USING (true);

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS payment_instructions text;