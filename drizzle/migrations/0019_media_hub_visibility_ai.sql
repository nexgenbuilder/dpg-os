ALTER TABLE public.media ADD COLUMN IF NOT EXISTS storage_bucket text NOT NULL DEFAULT 'site-media';
UPDATE public.media SET storage_bucket = 'project-media' WHERE storage_path LIKE 'projects/%' OR storage_path LIKE 'library/%';
ALTER TABLE public.media ADD CONSTRAINT media_storage_bucket_check CHECK (storage_bucket IN ('site-media','project-media'));
ALTER TABLE public.media ADD CONSTRAINT media_visibility_check CHECK (visibility IN ('public','client','private'));
COMMENT ON COLUMN public.media.visibility IS 'private = Internal (team only), client = Client-shareable, public = Website';
CREATE INDEX IF NOT EXISTS media_tags_gin ON public.media USING gin (tags);

CREATE POLICY "team media insert" ON public.media FOR INSERT TO authenticated
  WITH CHECK ((public.can_write('projects') OR public.can_write('estimating')) AND visibility IN ('private','client'));
CREATE POLICY "team media update" ON public.media FOR UPDATE TO authenticated
  USING ((public.can_write('projects') OR public.can_write('estimating')) AND visibility IN ('private','client'))
  WITH CHECK ((public.can_write('projects') OR public.can_write('estimating')) AND visibility IN ('private','client'));

CREATE POLICY "project media upload estimating" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'project-media' AND public.can_write('estimating'));

CREATE TABLE public.media_proposal_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  estimate_version_id uuid NOT NULL REFERENCES public.estimate_versions(id) ON DELETE CASCADE,
  linked_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, estimate_version_id)
);
GRANT SELECT, INSERT, DELETE ON public.media_proposal_links TO authenticated;
GRANT ALL ON public.media_proposal_links TO service_role;
ALTER TABLE public.media_proposal_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "media proposal links read" ON public.media_proposal_links FOR SELECT TO authenticated USING (true);
CREATE POLICY "media proposal links insert" ON public.media_proposal_links FOR INSERT TO authenticated
  WITH CHECK (public.can_write('estimating') OR public.can_write('blog') OR public.can_write('projects'));
CREATE POLICY "media proposal links delete" ON public.media_proposal_links FOR DELETE TO authenticated
  USING (public.can_write('estimating') OR public.can_write('blog') OR public.can_write('projects'));

CREATE TABLE public.media_ai_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL UNIQUE REFERENCES public.media(id) ON DELETE CASCADE,
  description text,
  tags text[] NOT NULL DEFAULT '{}',
  category text,
  quality text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('processing','pending','accepted','dismissed','failed')),
  error text,
  model text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.media_ai_suggestions TO authenticated;
GRANT ALL ON public.media_ai_suggestions TO service_role;
ALTER TABLE public.media_ai_suggestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "media ai read" ON public.media_ai_suggestions FOR SELECT TO authenticated USING (true);
CREATE POLICY "media ai insert" ON public.media_ai_suggestions FOR INSERT TO authenticated
  WITH CHECK (public.can_write('projects') OR public.can_write('estimating') OR public.can_write('blog'));
CREATE POLICY "media ai update" ON public.media_ai_suggestions FOR UPDATE TO authenticated
  USING (public.can_write('projects') OR public.can_write('estimating') OR public.can_write('blog'))
  WITH CHECK (public.can_write('projects') OR public.can_write('estimating') OR public.can_write('blog'));
CREATE TRIGGER media_ai_suggestions_updated BEFORE UPDATE ON public.media_ai_suggestions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();