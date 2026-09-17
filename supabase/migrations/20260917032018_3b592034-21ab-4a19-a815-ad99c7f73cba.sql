
CREATE TYPE public.opportunity_stage AS ENUM ('QUALIFIED','SITE_VISIT','DESIGN_SCOPE','ESTIMATE','PROPOSAL','NEGOTIATION','WON','LOST');
CREATE TYPE public.project_status AS ENUM ('PRECONSTRUCTION','SCHEDULED','ACTIVE','ON_HOLD','PUNCH_LIST','COMPLETE','CANCELLED');

CREATE TABLE public.opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  relationship_id UUID REFERENCES public.relationships(id) ON DELETE SET NULL,
  property_address TEXT,
  city TEXT,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  lead_source TEXT,
  estimated_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  expected_close_date DATE,
  stage public.opportunity_stage NOT NULL DEFAULT 'QUALIFIED',
  probability INTEGER NOT NULL DEFAULT 25,
  project_types public.project_type[] NOT NULL DEFAULT '{}',
  description TEXT,
  next_action TEXT,
  next_action_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  proposal_sent_at TIMESTAMPTZ,
  won_at TIMESTAMPTZ,
  lost_reason TEXT,
  ai_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opportunities TO authenticated;
GRANT ALL ON public.opportunities TO service_role;
ALTER TABLE public.opportunities ENABLE ROW LEVEL SECURITY;
CREATE POLICY "opps read" ON public.opportunities FOR SELECT TO authenticated USING (true);
CREATE POLICY "opps write" ON public.opportunities FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));
CREATE TRIGGER opps_updated BEFORE UPDATE ON public.opportunities FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.opportunity_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES public.opportunities(id) ON DELETE CASCADE,
  project_type public.project_type NOT NULL,
  label TEXT,
  value NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opportunity_scopes TO authenticated;
GRANT ALL ON public.opportunity_scopes TO service_role;
ALTER TABLE public.opportunity_scopes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "opp scopes read" ON public.opportunity_scopes FOR SELECT TO authenticated USING (true);
CREATE POLICY "opp scopes write" ON public.opportunity_scopes FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));

CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE SET NULL,
  relationship_id UUID REFERENCES public.relationships(id) ON DELETE SET NULL,
  lead_source TEXT,
  property_address TEXT,
  city TEXT,
  contract_value NUMERIC(12,2) NOT NULL DEFAULT 0,
  sales_rep_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  project_manager_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.project_status NOT NULL DEFAULT 'PRECONSTRUCTION',
  start_date DATE,
  target_completion DATE,
  actual_completion DATE,
  progress INTEGER NOT NULL DEFAULT 0,
  current_phase TEXT,
  description TEXT,
  estimated_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  ai_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT ALL ON public.projects TO service_role;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "projects read" ON public.projects FOR SELECT TO authenticated USING (true);
CREATE POLICY "projects write" ON public.projects FOR ALL TO authenticated USING (public.can_write('projects')) WITH CHECK (public.can_write('projects'));
CREATE TRIGGER projects_updated BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.project_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  project_type public.project_type NOT NULL,
  label TEXT NOT NULL,
  value NUMERIC(12,2) NOT NULL DEFAULT 0,
  fields JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_scopes TO authenticated;
GRANT ALL ON public.project_scopes TO service_role;
ALTER TABLE public.project_scopes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "project scopes read" ON public.project_scopes FOR SELECT TO authenticated USING (true);
CREATE POLICY "project scopes write" ON public.project_scopes FOR ALL TO authenticated USING (public.can_write('projects')) WITH CHECK (public.can_write('projects'));

CREATE TABLE public.change_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  description TEXT,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'APPROVED',
  approved_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.change_orders TO authenticated;
GRANT ALL ON public.change_orders TO service_role;
ALTER TABLE public.change_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cos read" ON public.change_orders FOR SELECT TO authenticated USING (true);
CREATE POLICY "cos write" ON public.change_orders FOR ALL TO authenticated USING (public.can_write('projects') OR public.can_write('finance')) WITH CHECK (public.can_write('projects') OR public.can_write('finance'));

CREATE TABLE public.project_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  sort_order INTEGER NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_milestones TO authenticated;
GRANT ALL ON public.project_milestones TO service_role;
ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "milestones read" ON public.project_milestones FOR SELECT TO authenticated USING (true);
CREATE POLICY "milestones write" ON public.project_milestones FOR ALL TO authenticated USING (public.can_write('projects')) WITH CHECK (public.can_write('projects'));

CREATE TABLE public.visualizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  opportunity_id UUID REFERENCES public.opportunities(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visualizations TO authenticated;
GRANT ALL ON public.visualizations TO service_role;
ALTER TABLE public.visualizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "viz read" ON public.visualizations FOR SELECT TO authenticated USING (true);
CREATE POLICY "viz write" ON public.visualizations FOR ALL TO authenticated USING (public.can_write('projects') OR public.can_write('crm')) WITH CHECK (public.can_write('projects') OR public.can_write('crm'));
