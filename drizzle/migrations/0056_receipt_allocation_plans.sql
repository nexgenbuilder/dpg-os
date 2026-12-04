-- Reviewed allocation plans are NOT posted financial attribution.
-- Existing expense/project ledger remains authoritative until coordinated cutover.
CREATE TABLE public.expense_receipt_allocation_plans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 expense_id uuid NOT NULL REFERENCES public.expense_receipts(expense_id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK(revision>0),
 expected_project_id uuid REFERENCES public.projects(id) ON DELETE RESTRICT,
 assignments jsonb NOT NULL CHECK(jsonb_typeof(assignments)='array' AND jsonb_array_length(assignments) BETWEEN 1 AND 200),
 note text NOT NULL CHECK(char_length(btrim(note)) BETWEEN 1 AND 500),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(expense_id,revision)
);
ALTER TABLE public.expense_receipt_allocation_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expense_receipt_allocation_plans FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_receipt_allocation_plans TO authenticated;
GRANT INSERT(expense_id,revision,expected_project_id,assignments,note) ON public.expense_receipt_allocation_plans TO authenticated;
CREATE POLICY receipt_plan_read ON public.expense_receipt_allocation_plans FOR SELECT TO authenticated
 USING(public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY receipt_plan_insert ON public.expense_receipt_allocation_plans FOR INSERT TO authenticated
 WITH CHECK(created_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_receipt_allocation_plan() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE e public.expenses%ROWTYPE; receipt jsonb; n integer; item jsonb; idx integer; seen integer[]:=ARRAY[]::integer[]; p uuid; prev integer;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 SELECT * INTO e FROM public.expenses WHERE id=NEW.expense_id FOR UPDATE;
 IF NOT FOUND OR e.project_id IS DISTINCT FROM NEW.expected_project_id THEN RAISE EXCEPTION 'Expense attribution changed; refresh and review'; END IF;
 SELECT reviewed INTO receipt FROM public.expense_receipts WHERE expense_id=e.id;
 IF NOT FOUND OR e.amount IS DISTINCT FROM (receipt->>'total')::numeric THEN RAISE EXCEPTION 'Reviewed receipt unavailable'; END IF;
 SELECT coalesce(max(revision),0) INTO prev FROM public.expense_receipt_allocation_plans WHERE expense_id=e.id;
 IF NEW.revision<>prev+1 THEN RAISE EXCEPTION 'Allocation plan changed; refresh and review'; END IF;
 n:=jsonb_array_length(receipt->'items');
 IF jsonb_typeof(NEW.assignments) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.assignments)<>n OR octet_length(NEW.assignments::text)>40000
 THEN RAISE EXCEPTION 'Assign every purchase line exactly once'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.assignments) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR NOT (item ?& ARRAY['line','project_id'])
  OR (SELECT count(*) FROM jsonb_object_keys(item))<>2 OR jsonb_typeof(item->'line') IS DISTINCT FROM 'number'
  OR coalesce(item->>'line','') !~ '^[0-9]{1,3}$' OR jsonb_typeof(item->'project_id') NOT IN ('null','string')
  THEN RAISE EXCEPTION 'Invalid line assignment'; END IF;
  idx:=(item->>'line')::integer;
  IF idx<0 OR idx>=n OR idx=ANY(seen) THEN RAISE EXCEPTION 'Duplicate or unavailable receipt line'; END IF;
  seen:=array_append(seen,idx);
  p:=(item->>'project_id')::uuid;
  IF p IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=p) THEN RAISE EXCEPTION 'Project unavailable'; END IF;
 END LOOP;
 NEW.created_by:=auth.uid();NEW.created_at:=clock_timestamp();NEW.note:=btrim(NEW.note);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_receipt_allocation_plan() FROM PUBLIC,anon;
CREATE TRIGGER guard_receipt_allocation_plan BEFORE INSERT ON public.expense_receipt_allocation_plans FOR EACH ROW EXECUTE FUNCTION public.guard_receipt_allocation_plan();
