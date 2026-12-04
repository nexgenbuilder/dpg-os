CREATE OR REPLACE FUNCTION public.enforce_media_comparison_same_project()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.media_project_links
    WHERE project_id = NEW.project_id AND media_id = NEW.before_media_id
  ) OR NOT EXISTS (
    SELECT 1 FROM public.media_project_links
    WHERE project_id = NEW.project_id AND media_id = NEW.after_media_id
  ) THEN
    RAISE EXCEPTION 'Before and after photos must belong to the same project';
  END IF;
  RETURN NEW;
END;
$$;