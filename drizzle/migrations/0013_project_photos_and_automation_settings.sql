ALTER TABLE public.media ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public';
ALTER TABLE public.media_project_links ADD COLUMN IF NOT EXISTS album text NOT NULL DEFAULT 'General';

CREATE POLICY "project photos insert" ON public.media FOR INSERT TO authenticated
  WITH CHECK (can_write('projects') AND visibility = 'private');
CREATE POLICY "project photos update" ON public.media FOR UPDATE TO authenticated
  USING (can_write('projects') AND visibility = 'private')
  WITH CHECK (can_write('projects') AND visibility = 'private');

CREATE POLICY "project media read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'project-media');
CREATE POLICY "project media upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'project-media' AND (public.can_write('projects') OR public.can_write('blog')));

CREATE TABLE public.automation_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  n8n_base_url text,
  outbound_enabled boolean NOT NULL DEFAULT false,
  live_voice_enabled boolean NOT NULL DEFAULT true,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.automation_settings TO authenticated;
GRANT ALL ON public.automation_settings TO service_role;
ALTER TABLE public.automation_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "automation settings read" ON public.automation_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "automation settings admin insert" ON public.automation_settings FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "automation settings admin update" ON public.automation_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());