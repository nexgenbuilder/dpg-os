ALTER TABLE public.media
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS media_kind TEXT NOT NULL DEFAULT 'image',
  ADD COLUMN IF NOT EXISTS poster_url TEXT,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS media_storage_path_unique
  ON public.media(storage_path)
  WHERE storage_path IS NOT NULL;

CREATE TABLE public.site_media_placements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_key TEXT NOT NULL UNIQUE,
  page_label TEXT NOT NULL,
  placement_label TEXT NOT NULL,
  media_id UUID REFERENCES public.media(id) ON DELETE SET NULL,
  default_url TEXT NOT NULL,
  default_alt_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.site_media_placements TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_media_placements TO authenticated;
GRANT ALL ON public.site_media_placements TO service_role;
ALTER TABLE public.site_media_placements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "site placements public read"
  ON public.site_media_placements FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "site placements managed by content staff"
  ON public.site_media_placements FOR ALL TO authenticated
  USING (public.is_admin() OR public.can_write('blog'))
  WITH CHECK (public.is_admin() OR public.can_write('blog'));
CREATE TRIGGER site_media_placements_updated
  BEFORE UPDATE ON public.site_media_placements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key TEXT NOT NULL UNIQUE,
  setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.site_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_settings TO authenticated;
GRANT ALL ON public.site_settings TO service_role;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "site settings public read"
  ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "site settings admin manage"
  ON public.site_settings FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE TRIGGER site_settings_updated
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.site_settings (setting_key, setting_value)
VALUES ('appearance', '{"activeTheme":"dark"}'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;

CREATE POLICY "site media staff read objects"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'site-media' AND (public.is_admin() OR public.can_write('blog')));
CREATE POLICY "site media staff upload objects"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND (public.is_admin() OR public.can_write('blog')));
CREATE POLICY "site media staff update objects"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'site-media' AND (public.is_admin() OR public.can_write('blog')))
  WITH CHECK (bucket_id = 'site-media' AND (public.is_admin() OR public.can_write('blog')));
CREATE POLICY "site media staff delete objects"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'site-media' AND (public.is_admin() OR public.can_write('blog')));