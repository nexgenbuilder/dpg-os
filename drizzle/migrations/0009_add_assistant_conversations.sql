-- DPG Intelligence: separate conversations, saved per signed-in account.
-- Additive only: no existing table, column, policy or grant is altered.

CREATE TABLE public.assistant_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New conversation',
  context_type TEXT,
  context_id UUID,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.assistant_conversations IS 'DPG Intelligence conversation metadata, owned by one team member.';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assistant_conversations TO authenticated;
GRANT ALL ON public.assistant_conversations TO service_role;

ALTER TABLE public.assistant_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "assistant_conv owner read" ON public.assistant_conversations
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY "assistant_conv owner insert" ON public.assistant_conversations
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "assistant_conv owner update" ON public.assistant_conversations
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "assistant_conv owner delete" ON public.assistant_conversations
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

CREATE INDEX assistant_conv_owner_recent
  ON public.assistant_conversations (owner_id, last_message_at DESC);

-- Append-only transcript. Ownership is resolved through a security-definer
-- helper so the message policies never read the conversation table through RLS.
CREATE TABLE public.assistant_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.assistant_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.assistant_messages IS 'Saved assistant turns; content holds one UI message and its parts.';

GRANT SELECT, INSERT, DELETE ON public.assistant_messages TO authenticated;
GRANT ALL ON public.assistant_messages TO service_role;

ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX assistant_msg_conversation_order
  ON public.assistant_messages (conversation_id, created_at, id);

CREATE OR REPLACE FUNCTION public.owns_assistant_conversation(_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assistant_conversations c
    WHERE c.id = _conversation_id
      AND (c.owner_id = auth.uid() OR public.is_admin())
  );
$$;

COMMENT ON FUNCTION public.owns_assistant_conversation(uuid) IS 'True when the caller owns the conversation or is an admin.';

GRANT EXECUTE ON FUNCTION public.owns_assistant_conversation(uuid) TO authenticated;
GRANT ALL ON FUNCTION public.owns_assistant_conversation(uuid) TO service_role;

CREATE POLICY "assistant_msg owner read" ON public.assistant_messages
  FOR SELECT TO authenticated
  USING (public.owns_assistant_conversation(conversation_id));

CREATE POLICY "assistant_msg owner insert" ON public.assistant_messages
  FOR INSERT TO authenticated
  WITH CHECK (public.owns_assistant_conversation(conversation_id));

CREATE POLICY "assistant_msg owner delete" ON public.assistant_messages
  FOR DELETE TO authenticated
  USING (public.owns_assistant_conversation(conversation_id));

CREATE TRIGGER assistant_conv_updated BEFORE UPDATE ON public.assistant_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();