CREATE TABLE public.document_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('sales', 'operations', 'financials', 'payroll')),
  description text NOT NULL DEFAULT '',
  version_number integer NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  is_active boolean NOT NULL DEFAULT true,
  source_type text NOT NULL DEFAULT 'builtin' CHECK (source_type IN ('builtin', 'uploaded')),
  storage_path text,
  original_filename text,
  mime_type text,
  body_sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_key, version_number)
);

CREATE INDEX idx_document_templates_key_active ON public.document_templates (template_key, is_active);

GRANT SELECT, INSERT, UPDATE ON public.document_templates TO authenticated;
GRANT ALL ON public.document_templates TO service_role;

ALTER TABLE public.document_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team can read document templates"
  ON public.document_templates
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins can insert document templates"
  ON public.document_templates
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update document templates"
  ON public.document_templates
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TRIGGER set_document_templates_updated_at
  BEFORE UPDATE ON public.document_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Team can read template files"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'document-templates');

CREATE POLICY "Admins can upload template files"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'document-templates' AND public.is_admin());

CREATE POLICY "Admins can update template files"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'document-templates' AND public.is_admin());

INSERT INTO public.document_templates (template_key, title, category, description, version_number, is_active, source_type)
VALUES
  ('estimate', 'Project Estimate', 'sales', 'Blank DPG estimate worksheet with scope sections, quantities, allowances, options, and totals.', 1, true, 'builtin'),
  ('proposal_contract', 'Proposal & Construction Contract', 'sales', 'Client-facing proposal and construction agreement covering scope, payment schedule, terms, and signatures.', 1, true, 'builtin'),
  ('design_agreement', 'Design Agreement', 'sales', 'Outdoor living design services agreement covering site survey, 3D concepts, revisions, and design fee.', 1, true, 'builtin'),
  ('work_order', 'Work Order', 'operations', 'Field work order for crews and supervisors with site address, scope tasks, schedule, and sign-off.', 1, true, 'builtin'),
  ('change_order', 'Change Order', 'operations', 'Formal change order recording scope adjustments, price impact, schedule impact, and client approval.', 1, true, 'builtin'),
  ('material_list', 'Material List & Walkthrough Sheet', 'operations', 'Job material list for sales rep, supervisor, client walkthrough sign-off, and vendor ordering.', 1, true, 'builtin'),
  ('invoice', 'Client Invoice', 'financials', 'DPG billing invoice with milestone breakdown, balance due, and payment instructions.', 1, true, 'builtin'),
  ('payroll_report', 'Crew Payroll & Timesheet Report', 'payroll', 'Weekly in-house crew hours ledger by worker and project with regular, overtime, and supervisor approval.', 1, true, 'builtin'),
  ('expense_report', 'Company Expense & Receipt Report', 'financials', 'One-time and recurring expense log with requester, project allocation, receipt reference, and Dave approval.', 1, true, 'builtin');