-- RLS's original self-update policy allows profile edits, not self-reactivation.
-- Preserve normal profile edits and the Auth signup trigger (which runs as its owner).
CREATE OR REPLACE FUNCTION public.guard_profile_activation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP='UPDATE' THEN
      IF NEW.id IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'Profile identity cannot change.'; END IF;
      IF NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN RETURN NEW; END IF;
      IF OLD.id=actor THEN RAISE EXCEPTION 'An employee cannot change their own activation state.'; END IF;
    ELSIF TG_OP='INSERT' THEN
      IF NEW.id=actor THEN RAISE EXCEPTION 'An employee cannot recreate their own profile.'; END IF;
    ELSE
      IF OLD.id=actor THEN RAISE EXCEPTION 'An employee cannot delete their own profile.'; END IF;
    END IF;
    IF actor IS NULL OR NOT COALESCE(public.is_admin(),false) OR
      NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND is_active) THEN
      RAISE EXCEPTION 'An active administrator must manage employee activation.';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_profile_activation() FROM PUBLIC, anon;
--> statement-breakpoint
CREATE TRIGGER guard_profile_activation BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_activation();
