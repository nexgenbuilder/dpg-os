CREATE TABLE public.team_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('DM','GROUP','RECORD')),
  title text,
  related_type text,
  related_id uuid,
  related_label text,
  dm_key text UNIQUE,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT record_thread_ref CHECK (kind <> 'RECORD' OR (related_type IS NOT NULL AND related_id IS NOT NULL))
);
CREATE UNIQUE INDEX team_threads_record_uq ON public.team_threads(related_type, related_id) WHERE kind = 'RECORD';

CREATE TABLE public.team_thread_members (
  thread_id uuid NOT NULL REFERENCES public.team_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  notify text NOT NULL DEFAULT 'all' CHECK (notify IN ('all','mentions','muted')),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id, user_id)
);
CREATE INDEX team_thread_members_user ON public.team_thread_members(user_id);

CREATE TABLE public.team_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.team_threads(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.team_messages(id) ON DELETE SET NULL,
  author_id uuid NOT NULL DEFAULT auth.uid(),
  body text NOT NULL DEFAULT '',
  mentions uuid[] NOT NULL DEFAULT '{}',
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_decision boolean NOT NULL DEFAULT false,
  decision_ref jsonb,
  decided_by uuid,
  pinned boolean NOT NULL DEFAULT false,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_messages_thread ON public.team_messages(thread_id, created_at);
CREATE INDEX team_messages_decision ON public.team_messages(is_decision) WHERE is_decision;

CREATE TABLE public.team_message_reactions (
  message_id uuid NOT NULL REFERENCES public.team_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  emoji text NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id, emoji)
);

GRANT SELECT, INSERT, UPDATE ON public.team_threads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_thread_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.team_messages TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.team_message_reactions TO authenticated;
GRANT ALL ON public.team_threads, public.team_thread_members, public.team_messages, public.team_message_reactions TO service_role;

CREATE OR REPLACE FUNCTION public.can_access_thread(_thread_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM team_thread_members m WHERE m.thread_id = _thread_id AND m.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM team_threads t WHERE t.id = _thread_id AND t.kind = 'RECORD')
  )
$$;

CREATE OR REPLACE FUNCTION public.is_thread_creator(_thread_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM team_threads t WHERE t.id = _thread_id AND t.created_by = auth.uid())
$$;

ALTER TABLE public.team_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_thread_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_message_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "threads read" ON public.team_threads FOR SELECT TO authenticated USING (public.can_access_thread(id));
CREATE POLICY "threads create group" ON public.team_threads FOR INSERT TO authenticated WITH CHECK (kind = 'GROUP' AND created_by = auth.uid());
CREATE POLICY "threads rename" ON public.team_threads FOR UPDATE TO authenticated USING (created_by = auth.uid() AND kind = 'GROUP') WITH CHECK (created_by = auth.uid() AND kind = 'GROUP');

CREATE POLICY "members read" ON public.team_thread_members FOR SELECT TO authenticated USING (public.can_access_thread(thread_id));
CREATE POLICY "members add" ON public.team_thread_members FOR INSERT TO authenticated WITH CHECK (public.is_thread_creator(thread_id) OR user_id = auth.uid() AND public.can_access_thread(thread_id));
CREATE POLICY "members update own" ON public.team_thread_members FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "members leave" ON public.team_thread_members FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.is_thread_creator(thread_id));

CREATE POLICY "messages read" ON public.team_messages FOR SELECT TO authenticated USING (public.can_access_thread(thread_id));
CREATE POLICY "messages post" ON public.team_messages FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid() AND public.can_access_thread(thread_id));
CREATE POLICY "messages update" ON public.team_messages FOR UPDATE TO authenticated USING (public.can_access_thread(thread_id)) WITH CHECK (public.can_access_thread(thread_id));

CREATE POLICY "reactions read" ON public.team_message_reactions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.team_messages m WHERE m.id = message_id AND public.can_access_thread(m.thread_id)));
CREATE POLICY "reactions add" ON public.team_message_reactions FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.team_messages m WHERE m.id = message_id AND public.can_access_thread(m.thread_id)));
CREATE POLICY "reactions remove" ON public.team_message_reactions FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Only the author may change body/deletion; anyone with access may pin or flag decisions. Thread, author and creation time never change.
CREATE OR REPLACE FUNCTION public.guard_team_message()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.thread_id <> OLD.thread_id OR NEW.author_id <> OLD.author_id OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Message thread, author and time cannot change';
  END IF;
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
    RAISE EXCEPTION 'Removed messages cannot be restored';
  END IF;
  IF (NEW.body IS DISTINCT FROM OLD.body OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
      OR NEW.attachments IS DISTINCT FROM OLD.attachments OR NEW.mentions IS DISTINCT FROM OLD.mentions)
     AND OLD.author_id <> auth.uid() THEN
    RAISE EXCEPTION 'Only the author can edit or remove a message';
  END IF;
  IF NEW.body IS DISTINCT FROM OLD.body THEN NEW.edited_at := now(); END IF;
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    NEW.body := ''; NEW.attachments := '[]'::jsonb;
  END IF;
  IF NEW.is_decision AND NOT OLD.is_decision THEN NEW.decided_by := auth.uid(); END IF;
  IF NOT NEW.is_decision THEN NEW.decided_by := NULL; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER team_message_guard BEFORE UPDATE ON public.team_messages FOR EACH ROW EXECUTE FUNCTION public.guard_team_message();

CREATE OR REPLACE FUNCTION public.after_team_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t team_threads; author_name text; r record;
BEGIN
  SELECT * INTO t FROM team_threads WHERE id = NEW.thread_id;
  UPDATE team_threads SET last_message_at = NEW.created_at WHERE id = NEW.thread_id;
  -- Posting joins RECORD threads and marks the author's read point.
  INSERT INTO team_thread_members(thread_id, user_id, last_read_at) VALUES (NEW.thread_id, NEW.author_id, NEW.created_at)
    ON CONFLICT (thread_id, user_id) DO UPDATE SET last_read_at = EXCLUDED.last_read_at;
  SELECT coalesce(full_name, email, 'A teammate') INTO author_name FROM profiles WHERE id = NEW.author_id;
  FOR r IN
    SELECT m.user_id, m.notify FROM team_thread_members m
    WHERE m.thread_id = NEW.thread_id AND m.user_id <> NEW.author_id AND m.notify <> 'muted'
    UNION
    SELECT u, 'mentions' FROM unnest(NEW.mentions) u
    WHERE u <> NEW.author_id AND NOT EXISTS (SELECT 1 FROM team_thread_members m2 WHERE m2.thread_id = NEW.thread_id AND m2.user_id = u)
  LOOP
    IF NEW.author_id = ANY(NEW.mentions) AND false THEN NULL; END IF;
    IF r.user_id = ANY(NEW.mentions) OR (r.notify = 'all' AND t.kind = 'DM') THEN
      INSERT INTO notifications(user_id, event_type, title, body, link_path)
      VALUES (r.user_id,
        CASE WHEN r.user_id = ANY(NEW.mentions) THEN 'TEAM_MENTION' ELSE 'TEAM_MESSAGE' END,
        CASE WHEN r.user_id = ANY(NEW.mentions) THEN author_name || ' mentioned you' ELSE 'New message from ' || author_name END,
        left(NEW.body, 160), '/os/messages?thread=' || NEW.thread_id);
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER team_message_after AFTER INSERT ON public.team_messages FOR EACH ROW EXECUTE FUNCTION public.after_team_message();

CREATE OR REPLACE FUNCTION public.start_direct_thread(_other uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); k text; tid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _other IS NULL OR _other = me THEN RAISE EXCEPTION 'Choose another teammate'; END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = _other) THEN RAISE EXCEPTION 'Teammate not found'; END IF;
  k := least(me::text, _other::text) || ':' || greatest(me::text, _other::text);
  INSERT INTO team_threads(kind, dm_key, created_by) VALUES ('DM', k, me)
    ON CONFLICT (dm_key) DO NOTHING RETURNING id INTO tid;
  IF tid IS NULL THEN SELECT id INTO tid FROM team_threads WHERE dm_key = k; END IF;
  INSERT INTO team_thread_members(thread_id, user_id) VALUES (tid, me), (tid, _other) ON CONFLICT DO NOTHING;
  RETURN tid;
END $$;

CREATE OR REPLACE FUNCTION public.get_record_thread(_type text, _id uuid, _label text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); tid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF _type NOT IN ('project','opportunity','estimate') THEN RAISE EXCEPTION 'Unsupported record type'; END IF;
  IF _type = 'project' AND NOT EXISTS (SELECT 1 FROM projects WHERE id = _id) THEN RAISE EXCEPTION 'Record not found'; END IF;
  IF _type = 'opportunity' AND NOT EXISTS (SELECT 1 FROM opportunities WHERE id = _id) THEN RAISE EXCEPTION 'Record not found'; END IF;
  IF _type = 'estimate' AND NOT EXISTS (SELECT 1 FROM estimates WHERE id = _id) THEN RAISE EXCEPTION 'Record not found'; END IF;
  INSERT INTO team_threads(kind, related_type, related_id, related_label, title, created_by)
    VALUES ('RECORD', _type, _id, _label, _label, me)
    ON CONFLICT (related_type, related_id) WHERE kind = 'RECORD' DO NOTHING RETURNING id INTO tid;
  IF tid IS NULL THEN SELECT id INTO tid FROM team_threads WHERE kind = 'RECORD' AND related_type = _type AND related_id = _id; END IF;
  INSERT INTO team_thread_members(thread_id, user_id) VALUES (tid, me) ON CONFLICT DO NOTHING;
  RETURN tid;
END $$;

CREATE OR REPLACE FUNCTION public.create_group_thread(_title text, _members uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); tid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF coalesce(trim(_title), '') = '' THEN RAISE EXCEPTION 'Name the group'; END IF;
  INSERT INTO team_threads(kind, title, created_by) VALUES ('GROUP', trim(_title), me) RETURNING id INTO tid;
  INSERT INTO team_thread_members(thread_id, user_id)
    SELECT tid, u FROM (SELECT me AS u UNION SELECT unnest(_members)) s
    WHERE EXISTS (SELECT 1 FROM profiles p WHERE p.id = s.u) ON CONFLICT DO NOTHING;
  RETURN tid;
END $$;

REVOKE EXECUTE ON FUNCTION public.start_direct_thread(uuid), public.get_record_thread(text, uuid, text), public.create_group_thread(text, uuid[]) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.start_direct_thread(uuid), public.get_record_thread(text, uuid, text), public.create_group_thread(text, uuid[]), public.can_access_thread(uuid) TO authenticated;

CREATE OR REPLACE VIEW public.my_team_threads WITH (security_invoker = true) AS
SELECT t.id, t.kind, t.title, t.related_type, t.related_id, t.related_label, t.last_message_at, t.dm_key,
  m.notify, m.last_read_at,
  (SELECT count(*) FROM team_messages x WHERE x.thread_id = t.id AND x.created_at > m.last_read_at AND x.author_id <> auth.uid() AND x.deleted_at IS NULL)::int AS unread
FROM team_threads t JOIN team_thread_members m ON m.thread_id = t.id AND m.user_id = auth.uid();
GRANT SELECT ON public.my_team_threads TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.team_messages;

CREATE POLICY "team files read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'team-files' AND public.can_access_thread(((storage.foldername(name))[1])::uuid));
CREATE POLICY "team files upload" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'team-files' AND public.can_access_thread(((storage.foldername(name))[1])::uuid));