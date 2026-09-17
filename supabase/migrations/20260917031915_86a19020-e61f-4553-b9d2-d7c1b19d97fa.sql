
-- ============ ENUMS ============
CREATE TYPE public.app_role AS ENUM ('owner_admin','business_development','sales_rep','project_manager','accounting','field');
CREATE TYPE public.lead_status AS ENUM ('NEW','CONTACTED','QUALIFYING','QUALIFIED','UNQUALIFIED','CONVERTED','LOST');
CREATE TYPE public.priority_level AS ENUM ('LOW','MEDIUM','HIGH','URGENT');
CREATE TYPE public.project_type AS ENUM ('POOL','DRIVEWAY','LANDSCAPE','PATIO_POOL_DECK','OUTDOOR_KITCHEN','PERGOLA_STRUCTURE','COMPLETE_OUTDOOR_LIVING','OTHER');
CREATE TYPE public.company_type AS ENUM ('GENERAL_CONTRACTOR','BUILDER','ARCHITECT','DESIGNER','DEVELOPER','ENGINEER','REALTOR','PROPERTY_MANAGER','SUPPLIER','SUBCONTRACTOR','VENDOR','OTHER');
CREATE TYPE public.relationship_tier AS ENUM ('STRATEGIC','ACTIVE','DEVELOPING','NEW','DORMANT');

-- ============ HELPERS ============
CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- ============ PROFILES + ROLES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  title TEXT,
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'owner_admin');
$$;

CREATE OR REPLACE FUNCTION public.my_roles()
RETURNS SETOF public.app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.user_roles WHERE user_id = auth.uid();
$$;

-- module-level write permission
CREATE OR REPLACE FUNCTION public.can_write(_module TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND (
      ur.role = 'owner_admin'
      OR (_module = 'crm' AND ur.role IN ('sales_rep','business_development','project_manager'))
      OR (_module = 'projects' AND ur.role IN ('project_manager','sales_rep','field'))
      OR (_module = 'inventory' AND ur.role IN ('project_manager','field'))
      OR (_module = 'finance' AND ur.role IN ('accounting'))
      OR (_module = 'blog' AND ur.role IN ('business_development','accounting'))
      OR (_module = 'work')
    )
  );
$$;

CREATE POLICY "profiles readable by staff" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles self update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "profiles admin write" ON public.profiles FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "roles readable by staff" ON public.user_roles FOR SELECT TO authenticated USING (true);
CREATE POLICY "roles admin write" ON public.user_roles FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TRIGGER profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ COMPANIES ============
CREATE TABLE public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  company_type public.company_type NOT NULL DEFAULT 'OTHER',
  website TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  state TEXT DEFAULT 'CA',
  postal_code TEXT,
  relationship_owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  relationship_tier public.relationship_tier NOT NULL DEFAULT 'NEW',
  notes TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  last_interaction_at TIMESTAMPTZ,
  next_interaction_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.companies TO authenticated;
GRANT ALL ON public.companies TO service_role;
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "companies read" ON public.companies FOR SELECT TO authenticated USING (true);
CREATE POLICY "companies write" ON public.companies FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));
CREATE TRIGGER companies_updated BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ CONTACTS ============
CREATE TABLE public.contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  role_title TEXT,
  contact_type TEXT NOT NULL DEFAULT 'CUSTOMER',
  address TEXT,
  city TEXT,
  state TEXT DEFAULT 'CA',
  postal_code TEXT,
  lead_source TEXT,
  relationship_category TEXT,
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  tags TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  last_interaction_at TIMESTAMPTZ,
  next_interaction_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contacts TO authenticated;
GRANT ALL ON public.contacts TO service_role;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contacts read" ON public.contacts FOR SELECT TO authenticated USING (true);
CREATE POLICY "contacts write" ON public.contacts FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));
CREATE TRIGGER contacts_updated BEFORE UPDATE ON public.contacts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ RELATIONSHIPS ============
CREATE TABLE public.relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL DEFAULT 'REFERRAL_PARTNER',
  tier public.relationship_tier NOT NULL DEFAULT 'NEW',
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_interaction_at TIMESTAMPTZ,
  next_interaction_at TIMESTAMPTZ,
  introductions INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.relationships TO authenticated;
GRANT ALL ON public.relationships TO service_role;
ALTER TABLE public.relationships ENABLE ROW LEVEL SECURITY;
CREATE POLICY "relationships read" ON public.relationships FOR SELECT TO authenticated USING (true);
CREATE POLICY "relationships write" ON public.relationships FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));
CREATE TRIGGER relationships_updated BEFORE UPDATE ON public.relationships FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ LEADS ============
CREATE TABLE public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_code TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  property_address TEXT,
  city TEXT,
  state TEXT DEFAULT 'CA',
  postal_code TEXT,
  project_description TEXT,
  project_types public.project_type[] NOT NULL DEFAULT '{}',
  estimated_budget NUMERIC(12,2),
  desired_start_date DATE,
  desired_completion_date DATE,
  source TEXT,
  campaign TEXT,
  landing_page TEXT,
  relationship_company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  relationship_contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.lead_status NOT NULL DEFAULT 'NEW',
  priority public.priority_level NOT NULL DEFAULT 'MEDIUM',
  last_contact_at TIMESTAMPTZ,
  next_action TEXT,
  next_action_at TIMESTAMPTZ,
  notes TEXT,
  original_inquiry TEXT,
  ai_summary TEXT,
  converted_opportunity_id UUID,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.leads TO authenticated;
GRANT ALL ON public.leads TO service_role;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "leads read" ON public.leads FOR SELECT TO authenticated USING (true);
CREATE POLICY "leads write" ON public.leads FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));
CREATE TRIGGER leads_updated BEFORE UPDATE ON public.leads FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.lead_assignment_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  match_source TEXT,
  match_project_type public.project_type,
  match_city TEXT,
  min_budget NUMERIC(12,2),
  assign_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  round_robin BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lead_assignment_rules TO authenticated;
GRANT ALL ON public.lead_assignment_rules TO service_role;
ALTER TABLE public.lead_assignment_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rules read" ON public.lead_assignment_rules FOR SELECT TO authenticated USING (true);
CREATE POLICY "rules admin write" ON public.lead_assignment_rules FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
