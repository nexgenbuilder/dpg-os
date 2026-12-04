-- Publication remains OFF until every expense-cost reader is verified.
CREATE TABLE public.receipt_allocation_release (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
INSERT INTO public.receipt_allocation_release(singleton,enabled) VALUES(true,false);
ALTER TABLE public.receipt_allocation_release ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receipt_allocation_release FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.receipt_allocation_release TO authenticated;
CREATE POLICY receipt_release_read ON public.receipt_allocation_release FOR SELECT TO authenticated USING(true);
--> statement-breakpoint
-- Exact numeric arithmetic: allocate signed shared charges over positive lines,
-- distributing residual cents by largest remainder, then original line order.
-- Only derived project totals are exposed; the original receipt remains private.
CREATE FUNCTION public.calculate_receipt_project_totals(_receipt jsonb,_assignments jsonb)
 RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb; total numeric; n integer; tax numeric; discount numeric; other numeric;
BEGIN
 IF jsonb_typeof(_receipt->'items') IS DISTINCT FROM 'array' OR jsonb_typeof(_assignments) IS DISTINCT FROM 'array'
 OR octet_length(_receipt::text)>300000 OR octet_length(_assignments::text)>40000 THEN RAISE EXCEPTION 'Invalid receipt allocation'; END IF;
 n:=jsonb_array_length(_receipt->'items');
 IF n NOT BETWEEN 1 AND 200 OR jsonb_array_length(_assignments)<>n THEN RAISE EXCEPTION 'Assign every receipt line'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_receipt->'items') i WHERE coalesce(i->>'lineTotal','') !~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$')
 OR EXISTS(SELECT 1 FROM unnest(ARRAY['tax','discount','otherCharges','total']) k WHERE coalesce(_receipt->>k,'') !~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$')
 THEN RAISE EXCEPTION 'Invalid receipt amounts'; END IF;
 tax:=(_receipt->>'tax')::numeric*100; discount:=(_receipt->>'discount')::numeric*100; other:=(_receipt->>'otherCharges')::numeric*100; total:=(_receipt->>'total')::numeric*100;
 IF total<=0 OR discount<0 OR (SELECT sum((i->>'lineTotal')::numeric*100) FROM jsonb_array_elements(_receipt->'items') i)+tax-discount+other<>total THEN RAISE EXCEPTION 'Receipt does not reconcile'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_assignments) a WHERE jsonb_typeof(a) IS DISTINCT FROM 'object' OR NOT(a ?& ARRAY['line','project_id']) OR coalesce(a->>'line','') !~ '^[0-9]{1,3}$' OR jsonb_typeof(a->'project_id') NOT IN ('null','string'))
 THEN RAISE EXCEPTION 'Invalid assignment'; END IF;
 IF (SELECT count(DISTINCT (a->>'line')::integer) FROM jsonb_array_elements(_assignments) a)<>n
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(_assignments) a WHERE (a->>'line')::integer NOT BETWEEN 0 AND n-1)
 THEN RAISE EXCEPTION 'Duplicate or unavailable line'; END IF;
 WITH lines AS (
  SELECT (i.ordinality-1)::integer AS line,(i.value->>'lineTotal')::numeric*100 AS base
  FROM jsonb_array_elements(_receipt->'items') WITH ORDINALITY i(value,ordinality)
 ), weights AS (
  SELECT *,greatest(base,0) AS weight,sum(greatest(base,0)) OVER() AS denominator FROM lines
 ), shares AS (
  SELECT w.line,w.base,c.kind,c.amount,
   div(abs(c.amount)*w.weight,w.denominator) AS quotient,
   mod(abs(c.amount)*w.weight,w.denominator) AS remainder
  FROM weights w CROSS JOIN (VALUES ('tax',tax),('discount',-discount),('other',other)) c(kind,amount)
 ), ranked AS (
  SELECT *,row_number() OVER(PARTITION BY kind ORDER BY remainder DESC,line) AS rank,
   abs(amount)-sum(quotient) OVER(PARTITION BY kind) AS residual FROM shares
 ), line_totals AS (
  SELECT line,base+sum(sign(amount)*(quotient+CASE WHEN rank<=residual THEN 1 ELSE 0 END)) AS total_cents
  FROM ranked GROUP BY line,base
 ), project_totals AS (
  SELECT (a->>'project_id')::uuid AS project_id,sum(l.total_cents) AS total_cents
  FROM line_totals l JOIN jsonb_array_elements(_assignments) a ON (a->>'line')::integer=l.line
  GROUP BY (a->>'project_id')::uuid
 )
 SELECT jsonb_agg(jsonb_build_object('project_id',project_id,'total_cents',total_cents) ORDER BY project_id NULLS FIRST)
 INTO result FROM project_totals;
 IF result IS NULL OR (SELECT sum((x->>'total_cents')::numeric) FROM jsonb_array_elements(result) x) IS DISTINCT FROM total THEN RAISE EXCEPTION 'Allocation total mismatch'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.calculate_receipt_project_totals(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.calculate_receipt_project_totals(jsonb,jsonb) TO authenticated;
--> statement-breakpoint
CREATE TABLE public.expense_allocation_publications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE RESTRICT,
 plan_id uuid NOT NULL UNIQUE REFERENCES public.expense_receipt_allocation_plans(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK(revision>0),
 project_totals jsonb NOT NULL CHECK(jsonb_typeof(project_totals)='array' AND jsonb_array_length(project_totals) BETWEEN 1 AND 200),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(expense_id,revision)
);
ALTER TABLE public.expense_allocation_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expense_allocation_publications FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_allocation_publications TO authenticated;
GRANT INSERT(expense_id,plan_id) ON public.expense_allocation_publications TO authenticated;
-- Published aggregates follow visibility of their parent expense, not private receipt access.
CREATE POLICY receipt_publication_read ON public.expense_allocation_publications FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.expenses e WHERE e.id=expense_id));
CREATE POLICY receipt_publication_insert ON public.expense_allocation_publications FOR INSERT TO authenticated
 WITH CHECK(created_by=auth.uid() AND public.can_write('finance') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_receipt_publication() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE e public.expenses%ROWTYPE; p public.expense_receipt_allocation_plans%ROWTYPE; receipt jsonb; previous_revision integer;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.can_write('finance'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active finance permission required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.receipt_allocation_release WHERE singleton AND enabled) THEN RAISE EXCEPTION 'Receipt allocation publication disabled pending reporting acceptance'; END IF;
 SELECT * INTO e FROM public.expenses WHERE id=NEW.expense_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expense unavailable'; END IF;
 SELECT * INTO p FROM public.expense_receipt_allocation_plans WHERE id=NEW.plan_id AND expense_id=e.id;
 IF NOT FOUND OR p.expected_project_id IS DISTINCT FROM e.project_id OR p.revision<>(SELECT max(revision) FROM public.expense_receipt_allocation_plans WHERE expense_id=e.id)
 THEN RAISE EXCEPTION 'Review the latest allocation plan'; END IF;
 SELECT coalesce(max(revision),0) INTO previous_revision FROM public.expense_allocation_publications WHERE expense_id=e.id;
 IF p.revision<=previous_revision THEN RAISE EXCEPTION 'Allocation already published'; END IF;
 SELECT reviewed INTO receipt FROM public.expense_receipts WHERE expense_id=e.id;
 IF NOT FOUND OR (receipt->>'total')::numeric IS DISTINCT FROM e.amount THEN RAISE EXCEPTION 'Original receipt mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p.assignments) a WHERE a->>'project_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=(a->>'project_id')::uuid))
 THEN RAISE EXCEPTION 'Allocation project unavailable'; END IF;
 NEW.revision:=p.revision;NEW.project_totals:=public.calculate_receipt_project_totals(receipt,p.assignments);
 NEW.created_by:=auth.uid();NEW.created_at:=clock_timestamp();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_receipt_publication() FROM PUBLIC,anon;
CREATE TRIGGER guard_receipt_publication BEFORE INSERT ON public.expense_allocation_publications FOR EACH ROW EXECUTE FUNCTION public.guard_receipt_publication();
--> statement-breakpoint
CREATE FUNCTION public.guard_published_receipt_project() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.project_id IS DISTINCT FROM OLD.project_id AND EXISTS(SELECT 1 FROM public.expense_allocation_publications WHERE expense_id=OLD.id)
 THEN RAISE EXCEPTION 'Revise the published receipt allocation instead'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_published_receipt_project() FROM PUBLIC,anon;
CREATE TRIGGER guard_published_receipt_project BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.guard_published_receipt_project();
--> statement-breakpoint
-- One cost row per effective project/company allocation, or the original expense
-- when no publication exists. Parent expense IDs remain the evidence identity.
CREATE VIEW public.expense_project_cost_rows WITH (security_invoker=true) AS
 SELECT CASE WHEN p.id IS NULL THEN e.id::text ELSE e.id::text||':'||coalesce(a.value->>'project_id','company') END AS id,
 e.id AS expense_id,
 CASE WHEN p.id IS NULL THEN e.project_id ELSE (a.value->>'project_id')::uuid END AS project_id,
 CASE WHEN p.id IS NULL THEN e.amount ELSE (a.value->>'total_cents')::numeric/100 END AS amount,
 e.vendor,e.category,e.expense_date,e.receipt_url,coalesce(p.revision,0) AS allocation_revision
 FROM public.expenses e
 LEFT JOIN LATERAL (SELECT id,revision,project_totals FROM public.expense_allocation_publications WHERE expense_id=e.id ORDER BY revision DESC LIMIT 1) p ON true
 LEFT JOIN LATERAL jsonb_array_elements(p.project_totals) a(value) ON true;
REVOKE ALL ON public.expense_project_cost_rows FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.expense_project_cost_rows TO authenticated;
