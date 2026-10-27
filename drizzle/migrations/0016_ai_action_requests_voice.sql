ALTER TABLE public.ai_action_requests ADD COLUMN IF NOT EXISTS args jsonb;
ALTER TABLE public.ai_action_requests ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'chat';
CREATE OR REPLACE FUNCTION public.guard_ai_action_request() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.requested_at := now();
    NEW.expires_at := now() + interval '15 minutes';
    RETURN NEW;
  END IF;
  IF OLD.used_at IS NOT NULL THEN RAISE EXCEPTION 'Approval already used'; END IF;
  IF NEW.requested_at <> OLD.requested_at OR NEW.expires_at <> OLD.expires_at OR NEW.tool_call_id <> OLD.tool_call_id OR NEW.tool <> OLD.tool OR NEW.user_id <> OLD.user_id OR NEW.args IS DISTINCT FROM OLD.args OR NEW.source <> OLD.source THEN
    RAISE EXCEPTION 'Approval requests are fixed once created';
  END IF;
  RETURN NEW;
END $$;