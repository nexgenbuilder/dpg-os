-- Phase 3: AI-drafted contracts & design agreements
CREATE TABLE public.generated_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_type text NOT NULL CHECK (document_type IN ('contract', 'design_agreement')),
  title text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  opportunity_id uuid REFERENCES public.opportunities(id) ON DELETE SET NULL,
  estimate_version_id uuid REFERENCES public.estimate_versions(id) ON DELETE SET NULL,
  template_id uuid REFERENCES public.document_templates(id) ON DELETE SET NULL,
  source_notes text,
  body_markdown text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready_for_signature', 'signed', 'archived')),
  share_link_id uuid REFERENCES public.client_share_links(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.generated_documents TO authenticated;
GRANT ALL ON public.generated_documents TO service_role;
ALTER TABLE public.generated_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read generated documents" ON public.generated_documents FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can create generated documents" ON public.generated_documents FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Team can update draft generated documents" ON public.generated_documents FOR UPDATE TO authenticated USING (status <> 'signed') WITH CHECK (auth.uid() IS NOT NULL);

-- Phase 4: Work orders & material lists
CREATE TABLE public.work_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_number text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  estimate_version_id uuid REFERENCES public.estimate_versions(id) ON DELETE SET NULL,
  title text NOT NULL,
  scope_summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'in_progress', 'completed', 'cancelled')),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date date,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.work_orders TO authenticated;
GRANT ALL ON public.work_orders TO service_role;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read work orders" ON public.work_orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can create work orders" ON public.work_orders FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Team can update work orders" ON public.work_orders FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

CREATE TABLE public.material_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  work_order_id uuid REFERENCES public.work_orders(id) ON DELETE SET NULL,
  estimate_version_id uuid REFERENCES public.estimate_versions(id) ON DELETE SET NULL,
  stage text NOT NULL DEFAULT 'draft' CHECK (stage IN ('draft', 'ready_for_walkthrough', 'client_signed', 'sent_to_vendor', 'assigned_to_coordinator')),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  vendor_coordinator_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  client_signed_by text,
  client_signed_at timestamptz,
  due_date date,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.material_lists TO authenticated;
GRANT ALL ON public.material_lists TO service_role;
ALTER TABLE public.material_lists ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read material lists" ON public.material_lists FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can create material lists" ON public.material_lists FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Team can update material lists" ON public.material_lists FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

CREATE TABLE public.material_list_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_list_id uuid NOT NULL REFERENCES public.material_lists(id) ON DELETE CASCADE,
  name text NOT NULL,
  spec text,
  quantity numeric NOT NULL DEFAULT 1,
  unit text NOT NULL DEFAULT 'ea',
  vendor_name text,
  verified_in_walkthrough boolean NOT NULL DEFAULT false,
  notes text,
  sort_order integer NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.material_list_items TO authenticated;
GRANT ALL ON public.material_list_items TO service_role;
ALTER TABLE public.material_list_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can manage material list items" ON public.material_list_items FOR ALL TO authenticated USING (true) WITH CHECK (auth.uid() IS NOT NULL);

-- Phase 5: Expenses traceability, OCR receipts & recurring company expenses
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'pending_approval' CHECK (approval_status IN ('pending_approval', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_recurring boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recurrence_interval text CHECK (recurrence_interval IN ('monthly', 'quarterly', 'yearly')),
  ADD COLUMN IF NOT EXISTS receipt_storage_path text,
  ADD COLUMN IF NOT EXISTS ocr_extracted jsonb;

-- Phase 6: Append-only crew timesheets
CREATE TABLE public.timesheet_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pay_period_start date NOT NULL,
  pay_period_end date NOT NULL,
  storage_path text,
  original_filename text,
  ocr_status text NOT NULL DEFAULT 'pending' CHECK (ocr_status IN ('pending', 'extracted', 'confirmed', 'failed')),
  ocr_raw jsonb,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.timesheet_uploads TO authenticated;
GRANT ALL ON public.timesheet_uploads TO service_role;
ALTER TABLE public.timesheet_uploads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read timesheet uploads" ON public.timesheet_uploads FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can create timesheet uploads" ON public.timesheet_uploads FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Team can update timesheet uploads" ON public.timesheet_uploads FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

CREATE TABLE public.timesheet_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id uuid REFERENCES public.timesheet_uploads(id) ON DELETE SET NULL,
  worker_name text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  work_date date NOT NULL,
  regular_hours numeric NOT NULL DEFAULT 0,
  overtime_hours numeric NOT NULL DEFAULT 0,
  entry_kind text NOT NULL DEFAULT 'original' CHECK (entry_kind IN ('original', 'correction')),
  corrects_entry_id uuid REFERENCES public.timesheet_entries(id) ON DELETE SET NULL,
  notes text,
  confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.timesheet_entries TO authenticated;
GRANT ALL ON public.timesheet_entries TO service_role;
ALTER TABLE public.timesheet_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read timesheet entries" ON public.timesheet_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can append timesheet entries" ON public.timesheet_entries FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

-- Phase 7: Blockers & accountability
CREATE TABLE public.blockers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  waiting_on text NOT NULL DEFAULT '',
  responsible_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  due_date date,
  resolved_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.blockers TO authenticated;
GRANT ALL ON public.blockers TO service_role;
ALTER TABLE public.blockers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read blockers" ON public.blockers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can create blockers" ON public.blockers FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Team can update blockers" ON public.blockers FOR UPDATE TO authenticated USING (auth.uid() IS NOT NULL) WITH CHECK (auth.uid() IS NOT NULL);

-- Phase 8: Saved & weekly report runs
CREATE TABLE public.report_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_kind text NOT NULL CHECK (report_kind IN ('weekly_bundle', 'payroll', 'project_summary', 'financials', 'expenses', 'pipeline', 'materials')),
  period_start date,
  period_end date,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.report_runs TO authenticated;
GRANT ALL ON public.report_runs TO service_role;
ALTER TABLE public.report_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Team can read report runs" ON public.report_runs FOR SELECT TO authenticated USING (true);
CREATE POLICY "Team can create report runs" ON public.report_runs FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);