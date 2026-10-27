CREATE TABLE public.ai_action_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_call_id text NOT NULL UNIQUE,
  user_id uuid NOT NULL,
  conversation_id uuid,
  tool text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  used_at timestamptz,
  outcome text
);
GRANT SELECT, INSERT, UPDATE ON public.ai_action_requests TO authenticated;
GRANT ALL ON public.ai_action_requests TO service_role;
ALTER TABLE public.ai_action_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own action requests read" ON public.ai_action_requests FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "own action requests insert" ON public.ai_action_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND used_at IS NULL);
CREATE POLICY "own action requests claim" ON public.ai_action_requests FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Requests cannot be re-timed or reopened once created/used.
CREATE OR REPLACE FUNCTION public.guard_ai_action_request() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.requested_at := now();
    NEW.expires_at := now() + interval '15 minutes';
    RETURN NEW;
  END IF;
  IF OLD.used_at IS NOT NULL THEN RAISE EXCEPTION 'Approval already used'; END IF;
  IF NEW.requested_at <> OLD.requested_at OR NEW.expires_at <> OLD.expires_at OR NEW.tool_call_id <> OLD.tool_call_id OR NEW.tool <> OLD.tool OR NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'Approval requests are fixed once created';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_ai_action_request BEFORE INSERT OR UPDATE ON public.ai_action_requests FOR EACH ROW EXECUTE FUNCTION public.guard_ai_action_request();