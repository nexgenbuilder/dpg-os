CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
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
    SELECT 1 FROM public.user_roles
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
    SELECT 1 FROM public.user_roles ur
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

CREATE OR REPLACE FUNCTION public.set_user_roles(
  _target_user_id uuid,
  _roles public.app_role[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_is_owner boolean := public.is_owner();
  target_is_owner boolean;
  remaining_owners int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only Owner or Admin can change user permissions.';
  END IF;

  IF _roles IS NULL OR array_length(_roles, 1) IS NULL THEN
    RAISE EXCEPTION 'At least one role is required.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _target_user_id AND role = 'owner_admin'
  ) INTO target_is_owner;

  IF target_is_owner AND NOT caller_is_owner THEN
    RAISE EXCEPTION 'Only the Owner can change the Owner account.';
  END IF;

  IF ('owner_admin'::public.app_role = ANY(_roles)) AND NOT caller_is_owner THEN
    RAISE EXCEPTION 'Only the Owner can assign the Owner role.';
  END IF;

  IF target_is_owner AND NOT ('owner_admin'::public.app_role = ANY(_roles)) THEN
    SELECT count(*) INTO remaining_owners
    FROM public.user_roles
    WHERE role = 'owner_admin' AND user_id <> _target_user_id;
    IF remaining_owners < 1 THEN
      RAISE EXCEPTION 'Cannot remove the last Owner.';
    END IF;
  END IF;

  DELETE FROM public.user_roles WHERE user_id = _target_user_id;
  INSERT INTO public.user_roles (user_id, role)
  SELECT _target_user_id, r FROM unnest(_roles) AS r
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_user_roles(uuid, public.app_role[]) TO authenticated;