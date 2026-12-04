CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles JOIN public.profiles p ON p.id=user_id AND p.is_active
    WHERE user_id = auth.uid() AND role = 'owner_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles JOIN public.profiles p ON p.id=user_id AND p.is_active
    WHERE user_id = auth.uid() AND role IN ('owner_admin', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_write(_module text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur JOIN public.profiles p ON p.id=ur.user_id AND p.is_active
    WHERE ur.user_id = auth.uid() AND (
      ur.role IN ('owner_admin', 'admin')
      OR (_module = 'crm' AND ur.role IN ('sales_rep','business_development','project_manager','estimator'))
      OR (_module = 'projects' AND ur.role IN ('project_manager','sales_rep','field','estimator'))
      OR (_module = 'inventory' AND ur.role IN ('project_manager','field','estimator'))
      OR (_module = 'estimating' AND ur.role IN ('estimator','project_manager','sales_rep','business_development'))
      OR (_module = 'finance' AND ur.role IN ('accounting'))
      OR (_module = 'blog' AND ur.role IN ('business_development','accounting'))
      OR (_module = 'work')
    )
  );
$$;


--> statement-breakpoint
-- The live expense form supports weekly recurrence alongside the stored choices.
ALTER TABLE public.expenses DROP CONSTRAINT expenses_recurrence_interval_check;
ALTER TABLE public.expenses ADD CHECK (recurrence_interval IN ('weekly','monthly','quarterly','yearly'));
--> statement-breakpoint
CREATE FUNCTION public.guard_expense_approval() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.approval_status='pending_approval' AND NEW.approved_by IS NULL AND NEW.approved_at IS NULL THEN RETURN NEW; END IF;
 ELSIF (NEW.approval_status,NEW.approved_by,NEW.approved_at) IS NOT DISTINCT FROM
       (OLD.approval_status,OLD.approved_by,OLD.approved_at) THEN
   IF OLD.approval_status='approved' AND (NEW.amount,NEW.vendor,NEW.expense_date) IS DISTINCT FROM (OLD.amount,OLD.vendor,OLD.expense_date)
   THEN RAISE EXCEPTION 'Return the expense to review before changing approved purchase details'; END IF;
   RETURN NEW;
 END IF;
 IF NOT public.is_owner() THEN RAISE EXCEPTION 'Active owner approval required'; END IF;
 IF NEW.approval_status='pending_approval' THEN NEW.approved_by:=NULL; NEW.approved_at:=NULL;
 ELSE NEW.approved_by:=auth.uid(); NEW.approved_at:=statement_timestamp(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_expense_approval BEFORE INSERT OR UPDATE ON public.expenses
FOR EACH ROW EXECUTE FUNCTION public.guard_expense_approval();
--> statement-breakpoint
CREATE OR REPLACE VIEW public.expense_project_cost_rows WITH (security_invoker=true) AS
 SELECT CASE WHEN p.id IS NULL THEN e.id::text ELSE e.id::text||':'||coalesce(a.value->>'project_id','company') END AS id,
 e.id AS expense_id,
 CASE WHEN p.id IS NULL THEN e.project_id ELSE (a.value->>'project_id')::uuid END AS project_id,
 CASE WHEN p.id IS NULL THEN e.amount ELSE (a.value->>'total_cents')::numeric/100 END AS amount,
 e.vendor,e.category,e.expense_date,e.receipt_url,coalesce(p.revision,0) AS allocation_revision
 FROM public.expenses e
 LEFT JOIN LATERAL (SELECT id,revision,project_totals FROM public.expense_allocation_publications WHERE expense_id=e.id ORDER BY revision DESC LIMIT 1) p ON true
 LEFT JOIN LATERAL jsonb_array_elements(p.project_totals) a(value) ON true
 WHERE e.approval_status='approved';

--> statement-breakpoint
-- The live permission editor uses set_user_roles. Direct grants inherited from
-- Supabase defaults would bypass that RPC's owner and last-owner checks.
REVOKE ALL ON public.user_roles FROM anon,authenticated;
GRANT SELECT ON public.user_roles TO authenticated;
REVOKE TRUNCATE,TRIGGER,REFERENCES ON public.profiles,public.expenses FROM anon,authenticated;

--> statement-breakpoint
-- Retain historical unlinked corrections. Require an explicit predecessor for new entries.
CREATE FUNCTION public.check_timesheet_predecessor() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF (NEW.entry_kind='correction') <> (NEW.corrects_entry_id IS NOT NULL) OR NEW.corrects_entry_id=NEW.id THEN
    RAISE EXCEPTION 'Select the entry being corrected';
  END IF;
  IF NEW.corrects_entry_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.corrects_entry_id::text, 0));
    IF EXISTS (SELECT 1 FROM public.timesheet_entries WHERE corrects_entry_id=NEW.corrects_entry_id) THEN
      RAISE EXCEPTION 'This timesheet entry already has a correction';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_timesheet_predecessor BEFORE INSERT ON public.timesheet_entries
FOR EACH ROW EXECUTE FUNCTION public.check_timesheet_predecessor();
REVOKE TRUNCATE,TRIGGER,REFERENCES ON public.timesheet_entries FROM anon,authenticated;
