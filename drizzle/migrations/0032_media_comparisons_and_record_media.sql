CREATE TABLE IF NOT EXISTS public.media_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  before_media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  after_media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  caption text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_comparisons_distinct_photos CHECK (before_media_id <> after_media_id)
);

CREATE INDEX IF NOT EXISTS idx_media_comparisons_project ON public.media_comparisons(project_id);

CREATE OR REPLACE FUNCTION public.enforce_media_comparison_same_project()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  before_proj uuid;
  after_proj uuid;
BEGIN
  SELECT project_id INTO before_proj FROM public.media WHERE id = NEW.before_media_id;
  SELECT project_id INTO after_proj FROM public.media WHERE id = NEW.after_media_id;
  IF before_proj IS DISTINCT FROM NEW.project_id OR after_proj IS DISTINCT FROM NEW.project_id THEN
    RAISE EXCEPTION 'Before and after photos must belong to the same project';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_media_comparisons_same_project ON public.media_comparisons;
CREATE TRIGGER trg_media_comparisons_same_project
  BEFORE INSERT OR UPDATE ON public.media_comparisons
  FOR EACH ROW EXECUTE FUNCTION public.enforce_media_comparison_same_project();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_comparisons TO authenticated;
GRANT ALL ON public.media_comparisons TO service_role;

ALTER TABLE public.media_comparisons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "media_comparisons_read_team"
  ON public.media_comparisons FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "media_comparisons_write_editors"
  ON public.media_comparisons FOR INSERT TO authenticated
  WITH CHECK (public.can_write('projects') OR public.can_write('estimating'));

CREATE POLICY "media_comparisons_update_editors"
  ON public.media_comparisons FOR UPDATE TO authenticated
  USING (public.can_write('projects') OR public.can_write('estimating'))
  WITH CHECK (public.can_write('projects') OR public.can_write('estimating'));

CREATE POLICY "media_comparisons_delete_editors"
  ON public.media_comparisons FOR DELETE TO authenticated
  USING (public.can_write('projects') OR public.can_write('estimating'));

CREATE TABLE IF NOT EXISTS public.record_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_type text NOT NULL CHECK (record_type IN ('estimate_version', 'invoice')),
  record_id uuid NOT NULL,
  media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  caption text,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (record_type, record_id, media_id)
);

CREATE INDEX IF NOT EXISTS idx_record_media_lookup ON public.record_media(record_type, record_id, sort_order);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.record_media TO authenticated;
GRANT ALL ON public.record_media TO service_role;

ALTER TABLE public.record_media ENABLE ROW LEVEL SECURITY;

CREATE POLICY "record_media_read_team"
  ON public.record_media FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "record_media_write_editors"
  ON public.record_media FOR INSERT TO authenticated
  WITH CHECK (
    (record_type = 'estimate_version' AND public.can_write('estimating'))
    OR (record_type = 'invoice' AND (public.can_write('financials') OR public.can_write('estimating')))
  );

CREATE POLICY "record_media_update_editors"
  ON public.record_media FOR UPDATE TO authenticated
  USING (
    (record_type = 'estimate_version' AND public.can_write('estimating'))
    OR (record_type = 'invoice' AND (public.can_write('financials') OR public.can_write('estimating')))
  )
  WITH CHECK (
    (record_type = 'estimate_version' AND public.can_write('estimating'))
    OR (record_type = 'invoice' AND (public.can_write('financials') OR public.can_write('estimating')))
  );

CREATE POLICY "record_media_delete_editors"
  ON public.record_media FOR DELETE TO authenticated
  USING (
    (record_type = 'estimate_version' AND public.can_write('estimating'))
    OR (record_type = 'invoice' AND (public.can_write('financials') OR public.can_write('estimating')))
  );
