-- Original approved arguments remain immutable; also bind conversation and deny expired claims.
CREATE OR REPLACE FUNCTION public.guard_ai_action_request() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    NEW.requested_at:=now();
    NEW.expires_at:=now()+interval '15 minutes';
    RETURN NEW;
  END IF;
  IF OLD.used_at IS NOT NULL THEN RAISE EXCEPTION 'Approval already used'; END IF;
  IF NEW.requested_at IS DISTINCT FROM OLD.requested_at OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
    OR NEW.tool_call_id IS DISTINCT FROM OLD.tool_call_id OR NEW.tool IS DISTINCT FROM OLD.tool
    OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.conversation_id IS DISTINCT FROM OLD.conversation_id
    OR NEW.args IS DISTINCT FROM OLD.args OR NEW.source IS DISTINCT FROM OLD.source THEN
    RAISE EXCEPTION 'Approval requests are fixed once created';
  END IF;
  IF NEW.used_at IS NOT NULL AND NEW.outcome='approved' AND (OLD.expires_at<=now() OR OLD.args IS NULL) THEN
    RAISE EXCEPTION 'Approval expired or lacks bound arguments';
  END IF;
  RETURN NEW;
END $$;
