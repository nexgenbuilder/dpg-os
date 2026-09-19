-- ============ LABOR MANAGEMENT ============
CREATE TABLE public.labor_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  cost_method text NOT NULL DEFAULT 'HOURLY',
  default_rate numeric NOT NULL DEFAULT 0,
  default_unit_code text NOT NULL DEFAULT 'HOUR',
  default_burden_factor numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_classes TO authenticated;
GRANT ALL ON public.labor_classes TO service_role;
ALTER TABLE public.labor_classes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "labor classes readable" ON public.labor_classes FOR SELECT TO authenticated USING (true);
CREATE POLICY "labor classes writable" ON public.labor_classes FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER labor_classes_updated BEFORE UPDATE ON public.labor_classes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.labor_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  labor_class_id uuid NOT NULL REFERENCES public.labor_classes(id),
  cost_method text NOT NULL DEFAULT 'HOURLY',
  unit_code text NOT NULL DEFAULT 'HOUR',
  rate numeric NOT NULL,
  burden_factor numeric NOT NULL DEFAULT 0,
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  expiration_date date,
  is_current boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.labor_rates TO authenticated;
GRANT ALL ON public.labor_rates TO service_role;
ALTER TABLE public.labor_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "labor rates readable" ON public.labor_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "labor rates writable" ON public.labor_rates FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));

CREATE OR REPLACE FUNCTION public.supersede_labor_rate()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.is_current THEN
    UPDATE public.labor_rates
      SET is_current = false, expiration_date = COALESCE(expiration_date, NEW.effective_date)
    WHERE labor_class_id = NEW.labor_class_id AND id <> NEW.id AND is_current;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER labor_rate_supersede AFTER INSERT ON public.labor_rates
FOR EACH ROW EXECUTE FUNCTION public.supersede_labor_rate();

-- ============ SUBCONTRACTORS ============
CREATE TABLE public.subcontractors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  company_id uuid REFERENCES public.companies(id),
  contact_name text,
  phone text,
  email text,
  address text,
  city text,
  state text,
  postal_code text,
  trades text[] NOT NULL DEFAULT '{}',
  service_area text,
  license_number text,
  license_expires date,
  insurance_carrier text,
  insurance_expires date,
  workers_comp_policy text,
  workers_comp_expires date,
  coi_on_file boolean NOT NULL DEFAULT false,
  coi_expires date,
  status text NOT NULL DEFAULT 'ACTIVE',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subcontractors TO authenticated;
GRANT ALL ON public.subcontractors TO service_role;
ALTER TABLE public.subcontractors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "subs readable" ON public.subcontractors FOR SELECT TO authenticated USING (true);
CREATE POLICY "subs writable" ON public.subcontractors FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER subcontractors_updated BEFORE UPDATE ON public.subcontractors FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.subcontractor_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subcontractor_id uuid NOT NULL REFERENCES public.subcontractors(id),
  trade text NOT NULL,
  unit_code text NOT NULL DEFAULT 'SQFT',
  rate numeric NOT NULL,
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  is_current boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subcontractor_rates TO authenticated;
GRANT ALL ON public.subcontractor_rates TO service_role;
ALTER TABLE public.subcontractor_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sub rates readable" ON public.subcontractor_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "sub rates writable" ON public.subcontractor_rates FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));

-- ============ ESTIMATES ============
CREATE TABLE public.estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_code text NOT NULL UNIQUE,
  name text NOT NULL,
  opportunity_id uuid REFERENCES public.opportunities(id),
  contact_id uuid REFERENCES public.contacts(id),
  company_id uuid REFERENCES public.companies(id),
  property_id uuid REFERENCES public.properties(id),
  description text,
  is_archived boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimates TO authenticated;
GRANT ALL ON public.estimates TO service_role;
ALTER TABLE public.estimates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "estimates readable" ON public.estimates FOR SELECT TO authenticated USING (true);
CREATE POLICY "estimates writable" ON public.estimates FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER estimates_updated BEFORE UPDATE ON public.estimates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.estimate_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  estimate_id uuid NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT',
  selling_price numeric NOT NULL DEFAULT 0,
  optional_selling_price numeric NOT NULL DEFAULT 0,
  projected_cost numeric NOT NULL DEFAULT 0,
  projected_profit numeric NOT NULL DEFAULT 0,
  projected_margin numeric NOT NULL DEFAULT 0,
  projected_markup numeric NOT NULL DEFAULT 0,
  revision_reason text,
  source_version_id uuid REFERENCES public.estimate_versions(id),
  notes text,
  locked_at timestamptz,
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id),
  accepted_at timestamptz,
  sent_at timestamptz,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (estimate_id, version_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimate_versions TO authenticated;
GRANT ALL ON public.estimate_versions TO service_role;
ALTER TABLE public.estimate_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "estimate versions readable" ON public.estimate_versions FOR SELECT TO authenticated USING (true);
CREATE POLICY "estimate versions writable" ON public.estimate_versions FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER estimate_versions_updated BEFORE UPDATE ON public.estimate_versions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.estimate_scopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.estimate_versions(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  customer_description text,
  internal_notes text,
  project_type project_type,
  quantity numeric NOT NULL DEFAULT 0,
  unit_code text NOT NULL DEFAULT 'SQFT',
  execution_method text NOT NULL DEFAULT 'SELF_PERFORM',
  commercial_class text NOT NULL DEFAULT 'BASE',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimate_scopes TO authenticated;
GRANT ALL ON public.estimate_scopes TO service_role;
ALTER TABLE public.estimate_scopes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "estimate scopes readable" ON public.estimate_scopes FOR SELECT TO authenticated USING (true);
CREATE POLICY "estimate scopes writable" ON public.estimate_scopes FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER estimate_scopes_updated BEFORE UPDATE ON public.estimate_scopes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX estimate_scopes_version_idx ON public.estimate_scopes(version_id);

CREATE TABLE public.estimate_cost_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_id uuid NOT NULL REFERENCES public.estimate_scopes(id) ON DELETE CASCADE,
  line_type text NOT NULL,
  responsibility text NOT NULL DEFAULT 'DPG',
  description text NOT NULL,
  material_id uuid REFERENCES public.materials(id),
  vendor_id uuid REFERENCES public.vendors(id),
  labor_class_id uuid REFERENCES public.labor_classes(id),
  subcontractor_id uuid REFERENCES public.subcontractors(id),
  cost_category_id uuid REFERENCES public.cost_categories(id),
  quantity numeric NOT NULL DEFAULT 0,
  unit_code text NOT NULL DEFAULT 'UNIT',
  crew_size numeric NOT NULL DEFAULT 1,
  duration numeric NOT NULL DEFAULT 1,
  unit_cost numeric NOT NULL DEFAULT 0,
  waste_factor numeric NOT NULL DEFAULT 0,
  burden_factor numeric NOT NULL DEFAULT 0,
  markup_percent numeric NOT NULL DEFAULT 0,
  allowance_amount numeric NOT NULL DEFAULT 0,
  selected_actual_cost numeric,
  includes_labor boolean NOT NULL DEFAULT false,
  includes_materials boolean NOT NULL DEFAULT false,
  includes_equipment boolean NOT NULL DEFAULT false,
  rate_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimate_cost_lines TO authenticated;
GRANT ALL ON public.estimate_cost_lines TO service_role;
ALTER TABLE public.estimate_cost_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cost lines readable" ON public.estimate_cost_lines FOR SELECT TO authenticated USING (true);
CREATE POLICY "cost lines writable" ON public.estimate_cost_lines FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER estimate_cost_lines_updated BEFORE UPDATE ON public.estimate_cost_lines FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX estimate_cost_lines_scope_idx ON public.estimate_cost_lines(scope_id);

CREATE TABLE public.estimate_factor_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.estimate_versions(id) ON DELETE CASCADE,
  scope_id uuid REFERENCES public.estimate_scopes(id) ON DELETE CASCADE,
  cost_line_id uuid REFERENCES public.estimate_cost_lines(id) ON DELETE CASCADE,
  factor_id uuid REFERENCES public.factors(id),
  name text NOT NULL,
  factor_type text NOT NULL DEFAULT 'PERCENTAGE',
  value numeric NOT NULL DEFAULT 0,
  calculation_mode text NOT NULL DEFAULT 'ADDITIVE',
  applies_to text NOT NULL DEFAULT 'PROJECT',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estimate_factor_applications TO authenticated;
GRANT ALL ON public.estimate_factor_applications TO service_role;
ALTER TABLE public.estimate_factor_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "factor apps readable" ON public.estimate_factor_applications FOR SELECT TO authenticated USING (true);
CREATE POLICY "factor apps writable" ON public.estimate_factor_applications FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE INDEX factor_apps_version_idx ON public.estimate_factor_applications(version_id);

-- ============ STATUS-BASED LOCKING ============
CREATE OR REPLACE FUNCTION public.estimate_version_is_locked(_version_id uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT COALESCE((SELECT status NOT IN ('DRAFT','IN_REVIEW') FROM public.estimate_versions WHERE id = _version_id), false);
$$;

CREATE OR REPLACE FUNCTION public.guard_locked_version()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_id uuid;
BEGIN
  v_id := COALESCE(NEW.version_id, OLD.version_id);
  IF public.estimate_version_is_locked(v_id) THEN
    RAISE EXCEPTION 'This estimate version is locked. Create a revision to make changes.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;

CREATE TRIGGER guard_scopes BEFORE INSERT OR UPDATE OR DELETE ON public.estimate_scopes
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_version();
CREATE TRIGGER guard_factor_apps BEFORE INSERT OR UPDATE OR DELETE ON public.estimate_factor_applications
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_version();

CREATE OR REPLACE FUNCTION public.guard_locked_cost_line()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE v_id uuid;
BEGIN
  SELECT s.version_id INTO v_id FROM public.estimate_scopes s WHERE s.id = COALESCE(NEW.scope_id, OLD.scope_id);
  IF v_id IS NOT NULL AND public.estimate_version_is_locked(v_id) THEN
    RAISE EXCEPTION 'This estimate version is locked. Create a revision to make changes.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;
CREATE TRIGGER guard_cost_lines BEFORE INSERT OR UPDATE OR DELETE ON public.estimate_cost_lines
FOR EACH ROW EXECUTE FUNCTION public.guard_locked_cost_line();

-- version row itself: once locked, only status/lifecycle metadata may change; ACCEPTED is permanent
CREATE OR REPLACE FUNCTION public.guard_version_row()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF OLD.status = 'ACCEPTED' AND NEW.status <> 'ACCEPTED' THEN
    RAISE EXCEPTION 'An accepted estimate version is permanently locked.';
  END IF;
  IF OLD.status NOT IN ('DRAFT','IN_REVIEW') THEN
    IF NEW.selling_price IS DISTINCT FROM OLD.selling_price
       OR NEW.projected_cost IS DISTINCT FROM OLD.projected_cost
       OR NEW.projected_profit IS DISTINCT FROM OLD.projected_profit
       OR NEW.projected_margin IS DISTINCT FROM OLD.projected_margin
       OR NEW.projected_markup IS DISTINCT FROM OLD.projected_markup
       OR NEW.optional_selling_price IS DISTINCT FROM OLD.optional_selling_price
       OR NEW.version_number IS DISTINCT FROM OLD.version_number THEN
      RAISE EXCEPTION 'Financial values on a locked estimate version cannot change. Create a revision instead.';
    END IF;
  END IF;
  IF NEW.status NOT IN ('DRAFT','IN_REVIEW') AND NEW.locked_at IS NULL THEN
    NEW.locked_at := now();
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER guard_version_row BEFORE UPDATE ON public.estimate_versions
FOR EACH ROW EXECUTE FUNCTION public.guard_version_row();

-- financial audit trail on version changes
CREATE OR REPLACE FUNCTION public.audit_estimate_version()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, previous_value, new_value)
    VALUES (auth.uid(), 'ESTIMATE_STATUS_CHANGED', 'estimate_version', NEW.id,
            'Version ' || NEW.version_number, OLD.status, NEW.status);
  END IF;
  IF NEW.selling_price IS DISTINCT FROM OLD.selling_price THEN
    INSERT INTO public.audit_events (actor_id, action, record_type, record_id, record_label, previous_value, new_value)
    VALUES (auth.uid(), 'ESTIMATE_PRICE_CHANGED', 'estimate_version', NEW.id,
            'Version ' || NEW.version_number, OLD.selling_price::text, NEW.selling_price::text);
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER audit_estimate_version AFTER UPDATE ON public.estimate_versions
FOR EACH ROW EXECUTE FUNCTION public.audit_estimate_version();