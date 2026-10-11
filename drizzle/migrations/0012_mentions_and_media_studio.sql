CREATE TABLE public.communication_mentions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  communication_id uuid NOT NULL REFERENCES public.communications(id) ON DELETE CASCADE,
  mentioned_user_id uuid NOT NULL,
  mentioned_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (communication_id, mentioned_user_id)
);
GRANT SELECT ON public.communication_mentions TO authenticated;
GRANT ALL ON public.communication_mentions TO service_role;
ALTER TABLE public.communication_mentions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "mentions readable" ON public.communication_mentions FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.add_communication_mentions(_communication_id uuid, _user_ids uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _c record; _n integer := 0; _u uuid; _who text;
BEGIN
  SELECT id, actor_id, subject, related_type, related_id INTO _c FROM communications WHERE id = _communication_id;
  IF _c.id IS NULL THEN RAISE EXCEPTION 'Communication not found'; END IF;
  IF _c.actor_id IS DISTINCT FROM auth.uid() AND NOT is_admin() THEN RAISE EXCEPTION 'Only the author can tag teammates'; END IF;
  SELECT coalesce(full_name, email, 'A teammate') INTO _who FROM profiles WHERE id = auth.uid();
  FOREACH _u IN ARRAY coalesce(_user_ids, '{}') LOOP
    IF _u = auth.uid() OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = _u) THEN CONTINUE; END IF;
    INSERT INTO communication_mentions (communication_id, mentioned_user_id, mentioned_by)
      VALUES (_communication_id, _u, auth.uid()) ON CONFLICT DO NOTHING;
    IF FOUND THEN
      INSERT INTO notifications (user_id, title, body, event_type, link_path)
      VALUES (_u, coalesce(_who,'A teammate') || ' tagged you', coalesce(_c.subject, 'Communication'), 'mention', '/os/communications?mentions=1');
      _n := _n + 1;
    END IF;
  END LOOP;
  RETURN _n;
END $$;
REVOKE ALL ON FUNCTION public.add_communication_mentions(uuid, uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_communication_mentions(uuid, uuid[]) TO authenticated;

ALTER TABLE public.media
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'website',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

CREATE TABLE public.media_project_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  linked_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, project_id)
);
GRANT SELECT, INSERT, DELETE ON public.media_project_links TO authenticated;
GRANT ALL ON public.media_project_links TO service_role;
ALTER TABLE public.media_project_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "media links readable" ON public.media_project_links FOR SELECT TO authenticated USING (true);
CREATE POLICY "media links write" ON public.media_project_links FOR INSERT TO authenticated WITH CHECK (can_write('projects') OR can_write('blog'));
CREATE POLICY "media links delete" ON public.media_project_links FOR DELETE TO authenticated USING (can_write('projects') OR can_write('blog'));