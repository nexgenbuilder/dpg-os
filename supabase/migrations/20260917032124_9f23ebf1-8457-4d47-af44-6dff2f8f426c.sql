
CREATE TYPE public.inventory_txn_type AS ENUM ('PURCHASE','RECEIVE','ALLOCATE','RELEASE','TRANSFER','CONSUME','RETURN','ADJUSTMENT');
CREATE TYPE public.invoice_status AS ENUM ('DRAFT','SENT','VIEWED','PARTIAL','PAID','OVERDUE','VOID');

CREATE TABLE public.inventory_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_locations TO authenticated;
GRANT ALL ON public.inventory_locations TO service_role;
ALTER TABLE public.inventory_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "loc read" ON public.inventory_locations FOR SELECT TO authenticated USING (true);
CREATE POLICY "loc write" ON public.inventory_locations FOR ALL TO authenticated USING (public.can_write('inventory')) WITH CHECK (public.can_write('inventory'));

CREATE TABLE public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  website TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sup read" ON public.suppliers FOR SELECT TO authenticated USING (true);
CREATE POLICY "sup write" ON public.suppliers FOR ALL TO authenticated USING (public.can_write('inventory')) WITH CHECK (public.can_write('inventory'));

CREATE TABLE public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Other',
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  unit TEXT NOT NULL DEFAULT 'EA',
  average_unit_cost NUMERIC(12,4) NOT NULL DEFAULT 0,
  quantity_on_hand NUMERIC(14,2) NOT NULL DEFAULT 0,
  quantity_allocated NUMERIC(14,2) NOT NULL DEFAULT 0,
  quantity_on_order NUMERIC(14,2) NOT NULL DEFAULT 0,
  reorder_threshold NUMERIC(14,2) NOT NULL DEFAULT 0,
  location_id UUID REFERENCES public.inventory_locations(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "items read" ON public.inventory_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "items write" ON public.inventory_items FOR ALL TO authenticated USING (public.can_write('inventory')) WITH CHECK (public.can_write('inventory'));
CREATE TRIGGER items_updated BEFORE UPDATE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  txn_type public.inventory_txn_type NOT NULL,
  quantity NUMERIC(14,2) NOT NULL,
  unit_cost NUMERIC(12,4),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.inventory_locations(id) ON DELETE SET NULL,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.inventory_transactions TO authenticated;
GRANT ALL ON public.inventory_transactions TO service_role;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "txn read" ON public.inventory_transactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "txn insert" ON public.inventory_transactions FOR INSERT TO authenticated WITH CHECK (public.can_write('inventory'));

CREATE TABLE public.assemblies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  project_type public.project_type,
  measurement_unit TEXT NOT NULL DEFAULT 'SQ FT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assemblies TO authenticated;
GRANT ALL ON public.assemblies TO service_role;
ALTER TABLE public.assemblies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "asm read" ON public.assemblies FOR SELECT TO authenticated USING (true);
CREATE POLICY "asm write" ON public.assemblies FOR ALL TO authenticated USING (public.can_write('inventory')) WITH CHECK (public.can_write('inventory'));

CREATE TABLE public.assembly_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assembly_id UUID NOT NULL REFERENCES public.assemblies(id) ON DELETE CASCADE,
  item_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  material_name TEXT NOT NULL,
  quantity_per_unit NUMERIC(14,4) NOT NULL DEFAULT 1,
  waste_factor NUMERIC(6,4) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'EA',
  sort_order INTEGER NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assembly_materials TO authenticated;
GRANT ALL ON public.assembly_materials TO service_role;
ALTER TABLE public.assembly_materials ENABLE ROW LEVEL SECURITY;
CREATE POLICY "asmmat read" ON public.assembly_materials FOR SELECT TO authenticated USING (true);
CREATE POLICY "asmmat write" ON public.assembly_materials FOR ALL TO authenticated USING (public.can_write('inventory')) WITH CHECK (public.can_write('inventory'));

CREATE TABLE public.project_material_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  item_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  assembly_id UUID REFERENCES public.assemblies(id) ON DELETE SET NULL,
  material_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'EA',
  quantity_required NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_material_requirements TO authenticated;
GRANT ALL ON public.project_material_requirements TO service_role;
ALTER TABLE public.project_material_requirements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pmr read" ON public.project_material_requirements FOR SELECT TO authenticated USING (true);
CREATE POLICY "pmr write" ON public.project_material_requirements FOR ALL TO authenticated USING (public.can_write('inventory') OR public.can_write('projects')) WITH CHECK (public.can_write('inventory') OR public.can_write('projects'));

CREATE TABLE public.project_inventory_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  quantity_allocated NUMERIC(14,2) NOT NULL DEFAULT 0,
  quantity_consumed NUMERIC(14,2) NOT NULL DEFAULT 0,
  allocated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_inventory_allocations TO authenticated;
GRANT ALL ON public.project_inventory_allocations TO service_role;
ALTER TABLE public.project_inventory_allocations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "alloc read" ON public.project_inventory_allocations FOR SELECT TO authenticated USING (true);
CREATE POLICY "alloc write" ON public.project_inventory_allocations FOR ALL TO authenticated USING (public.can_write('inventory')) WITH CHECK (public.can_write('inventory'));
CREATE TRIGGER alloc_updated BEFORE UPDATE ON public.project_inventory_allocations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Materials',
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  receipt_url TEXT,
  payment_method TEXT,
  description TEXT,
  entered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exp read" ON public.expenses FOR SELECT TO authenticated USING (true);
CREATE POLICY "exp write" ON public.expenses FOR ALL TO authenticated USING (public.can_write('finance') OR public.can_write('projects')) WITH CHECK (public.can_write('finance') OR public.can_write('projects'));

CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  status public.invoice_status NOT NULL DEFAULT 'DRAFT',
  milestone TEXT,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoices TO authenticated;
GRANT ALL ON public.invoices TO service_role;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "inv read" ON public.invoices FOR SELECT TO authenticated USING (true);
CREATE POLICY "inv write" ON public.invoices FOR ALL TO authenticated USING (public.can_write('finance')) WITH CHECK (public.can_write('finance'));
CREATE TRIGGER inv_updated BEFORE UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_items TO authenticated;
GRANT ALL ON public.invoice_items TO service_role;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "invitem read" ON public.invoice_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "invitem write" ON public.invoice_items FOR ALL TO authenticated USING (public.can_write('finance')) WITH CHECK (public.can_write('finance'));

CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_code TEXT NOT NULL UNIQUE,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  method TEXT,
  reference TEXT,
  notes TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pay read" ON public.payments FOR SELECT TO authenticated USING (true);
CREATE POLICY "pay write" ON public.payments FOR ALL TO authenticated USING (public.can_write('finance')) WITH CHECK (public.can_write('finance'));
