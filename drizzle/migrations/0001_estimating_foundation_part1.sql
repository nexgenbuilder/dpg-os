-- ============ permission helper extended for estimating ============
CREATE OR REPLACE FUNCTION public.can_write(_module text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND (
      ur.role = 'owner_admin'
      OR (_module = 'crm' AND ur.role IN ('sales_rep','business_development','project_manager','estimator'))
      OR (_module = 'projects' AND ur.role IN ('project_manager','sales_rep','field','estimator'))
      OR (_module = 'inventory' AND ur.role IN ('project_manager','field','estimator'))
      OR (_module = 'estimating' AND ur.role IN ('estimator','project_manager','sales_rep','business_development'))
      OR (_module = 'finance' AND ur.role IN ('accounting'))
      OR (_module = 'blog' AND ur.role IN ('business_development','accounting'))
      OR (_module = 'work')
    )
  );
$function$;

-- ============ properties ============
CREATE TABLE public.properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  address text NOT NULL,
  city text,
  state text,
  postal_code text,
  property_type text NOT NULL DEFAULT 'RESIDENTIAL',
  owner_contact_id uuid REFERENCES public.contacts(id),
  owner_company_id uuid REFERENCES public.companies(id),
  primary_contact_id uuid REFERENCES public.contacts(id),
  lot_size_sqft numeric,
  access_notes text,
  notes text,
  is_archived boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.properties TO authenticated;
GRANT ALL ON public.properties TO service_role;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "properties readable" ON public.properties FOR SELECT TO authenticated USING (true);
CREATE POLICY "properties writable" ON public.properties FOR ALL TO authenticated USING (public.can_write('crm')) WITH CHECK (public.can_write('crm'));
CREATE TRIGGER properties_updated BEFORE UPDATE ON public.properties FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX properties_city_idx ON public.properties(city);

ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES public.properties(id);
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS property_id uuid REFERENCES public.properties(id);

-- ============ measurement units ============
CREATE TABLE public.measurement_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  abbreviation text NOT NULL,
  unit_family text NOT NULL DEFAULT 'COUNT',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.measurement_units TO authenticated;
GRANT ALL ON public.measurement_units TO service_role;
ALTER TABLE public.measurement_units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "units readable" ON public.measurement_units FOR SELECT TO authenticated USING (true);
CREATE POLICY "units admin" ON public.measurement_units FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============ material classes ============
CREATE TABLE public.material_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  default_unit_code text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.material_classes TO authenticated;
GRANT ALL ON public.material_classes TO service_role;
ALTER TABLE public.material_classes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "material classes readable" ON public.material_classes FOR SELECT TO authenticated USING (true);
CREATE POLICY "material classes writable" ON public.material_classes FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));

-- ============ vendors ============
CREATE TABLE public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  company_id uuid REFERENCES public.companies(id),
  legacy_supplier_id uuid REFERENCES public.suppliers(id),
  phone text,
  email text,
  website text,
  address text,
  city text,
  state text,
  postal_code text,
  material_categories text[] NOT NULL DEFAULT '{}',
  payment_terms text,
  lead_time_days integer,
  is_preferred boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendors TO authenticated;
GRANT ALL ON public.vendors TO service_role;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vendors readable" ON public.vendors FOR SELECT TO authenticated USING (true);
CREATE POLICY "vendors writable" ON public.vendors FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER vendors_updated BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ materials ============
CREATE TABLE public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  material_class_id uuid REFERENCES public.material_classes(id),
  manufacturer text,
  description text,
  sku text,
  default_unit_code text NOT NULL DEFAULT 'SQFT',
  preferred_vendor_id uuid REFERENCES public.vendors(id),
  default_unit_cost numeric NOT NULL DEFAULT 0,
  default_waste_factor numeric NOT NULL DEFAULT 0,
  legacy_inventory_item_id uuid REFERENCES public.inventory_items(id),
  quantity_on_hand numeric NOT NULL DEFAULT 0,
  stock_location_id uuid REFERENCES public.inventory_locations(id),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.materials TO authenticated;
GRANT ALL ON public.materials TO service_role;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "materials readable" ON public.materials FOR SELECT TO authenticated USING (true);
CREATE POLICY "materials writable" ON public.materials FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER materials_updated BEFORE UPDATE ON public.materials FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX materials_class_idx ON public.materials(material_class_id);

-- ============ vendor material rates (historical) ============
CREATE TABLE public.vendor_material_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES public.vendors(id),
  material_id uuid NOT NULL REFERENCES public.materials(id),
  unit_code text NOT NULL,
  cost_per_unit numeric NOT NULL,
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  expiration_date date,
  is_current boolean NOT NULL DEFAULT true,
  notes text,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vendor_material_rates TO authenticated;
GRANT ALL ON public.vendor_material_rates TO service_role;
ALTER TABLE public.vendor_material_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "vendor rates readable" ON public.vendor_material_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "vendor rates writable" ON public.vendor_material_rates FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE INDEX vendor_rates_material_idx ON public.vendor_material_rates(material_id, is_current);

-- supersede prior current rate instead of overwriting it
CREATE OR REPLACE FUNCTION public.supersede_vendor_rate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.is_current THEN
    UPDATE public.vendor_material_rates
      SET is_current = false,
          expiration_date = COALESCE(expiration_date, NEW.effective_date)
    WHERE material_id = NEW.material_id
      AND vendor_id = NEW.vendor_id
      AND id <> NEW.id
      AND is_current;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER vendor_rate_supersede AFTER INSERT ON public.vendor_material_rates
FOR EACH ROW EXECUTE FUNCTION public.supersede_vendor_rate();

-- ============ cost categories ============
CREATE TABLE public.cost_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  cost_group text NOT NULL DEFAULT 'OTHER',
  description text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cost_categories TO authenticated;
GRANT ALL ON public.cost_categories TO service_role;
ALTER TABLE public.cost_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cost categories readable" ON public.cost_categories FOR SELECT TO authenticated USING (true);
CREATE POLICY "cost categories writable" ON public.cost_categories FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));

-- ============ factors engine ============
CREATE TABLE public.factors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  factor_type text NOT NULL DEFAULT 'PERCENTAGE',
  default_value numeric NOT NULL DEFAULT 0,
  applies_to text[] NOT NULL DEFAULT '{}',
  calculation_mode text NOT NULL DEFAULT 'ADDITIVE',
  default_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.factors TO authenticated;
GRANT ALL ON public.factors TO service_role;
ALTER TABLE public.factors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "factors readable" ON public.factors FOR SELECT TO authenticated USING (true);
CREATE POLICY "factors writable" ON public.factors FOR ALL TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER factors_updated BEFORE UPDATE ON public.factors FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ company settings (target economics, branding) ============
CREATE TABLE public.company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key text NOT NULL UNIQUE,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_settings TO authenticated;
GRANT ALL ON public.company_settings TO service_role;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "company settings readable" ON public.company_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "company settings admin" ON public.company_settings FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER company_settings_updated BEFORE UPDATE ON public.company_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();