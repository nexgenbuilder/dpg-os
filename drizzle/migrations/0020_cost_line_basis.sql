ALTER TABLE public.estimate_cost_lines ADD COLUMN IF NOT EXISTS basis text;
ALTER TABLE public.estimate_cost_lines ADD COLUMN IF NOT EXISTS basis_source_ref text;
ALTER TABLE public.estimate_cost_lines ADD CONSTRAINT estimate_cost_lines_basis_check CHECK (basis IS NULL OR basis IN ('VERIFIED','ESTIMATED','ASSUMPTION'));
ALTER TABLE public.estimate_cost_lines ADD CONSTRAINT estimate_cost_lines_basis_source_len CHECK (basis_source_ref IS NULL OR char_length(basis_source_ref) <= 500);
CREATE OR REPLACE FUNCTION public.guard_cost_line_basis() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.basis = 'VERIFIED' AND coalesce(btrim(NEW.basis_source_ref), '') = '' THEN
    RAISE EXCEPTION 'A verified line needs a source (quote, price list, plan page or measurement).';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER estimate_cost_lines_basis_guard BEFORE INSERT OR UPDATE OF basis, basis_source_ref ON public.estimate_cost_lines
  FOR EACH ROW EXECUTE FUNCTION public.guard_cost_line_basis();
COMMENT ON COLUMN public.estimate_cost_lines.basis IS 'VERIFIED (source required) / ESTIMATED / ASSUMPTION; NULL = unknown. Never affects totals.';