-- One pending request per browser-bound OAuth authorization transaction.
CREATE TABLE dpg_agent_private.oauth_pending_authorizations (
 id uuid PRIMARY KEY,
 browser_digest text NOT NULL CHECK(browser_digest ~ '^[0-9a-f]{64}$'),
 client_id text NOT NULL CHECK(char_length(client_id) BETWEEN 1 AND 512),
 redirect_uri text NOT NULL CHECK(char_length(redirect_uri) BETWEEN 1 AND 2048),
 resource text NOT NULL CHECK(char_length(resource) BETWEEN 1 AND 2048),
 client_state text NOT NULL CHECK(char_length(client_state) BETWEEN 1 AND 1024),
 challenge text NOT NULL CHECK(challenge ~ '^[A-Za-z0-9_-]{43}$'),
 scope text NOT NULL CHECK(scope='work.read'),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 expires_at timestamptz NOT NULL,
 employee_id uuid,
 session_id uuid,
 decision text CHECK(decision IN ('approved','denied')),
 decided_at timestamptz,
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '10 minutes'),
 CHECK((employee_id IS NULL)=(session_id IS NULL)),
 CHECK((decision IS NULL)=(decided_at IS NULL)),
 CHECK(decided_at IS NULL OR (employee_id IS NOT NULL AND decided_at>=created_at AND decided_at<expires_at))
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.oauth_pending_authorizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.oauth_pending_authorizations FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT,INSERT ON dpg_agent_private.oauth_pending_authorizations TO dpg_agent_metadata;
GRANT UPDATE(employee_id,session_id,decision,decided_at) ON dpg_agent_private.oauth_pending_authorizations TO dpg_agent_metadata;
CREATE POLICY metadata_oauth_pending_read ON dpg_agent_private.oauth_pending_authorizations FOR SELECT TO dpg_agent_metadata USING(true);
CREATE POLICY metadata_oauth_pending_insert ON dpg_agent_private.oauth_pending_authorizations FOR INSERT TO dpg_agent_metadata
 WITH CHECK(employee_id IS NULL AND session_id IS NULL AND decision IS NULL);
CREATE POLICY metadata_oauth_pending_update ON dpg_agent_private.oauth_pending_authorizations FOR UPDATE TO dpg_agent_metadata
 USING(decision IS NULL) WITH CHECK(employee_id IS NOT NULL AND session_id IS NOT NULL);
--> statement-breakpoint
CREATE FUNCTION dpg_agent_private.guard_oauth_pending_identity()
 RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF OLD.decision IS NOT NULL OR
  (OLD.employee_id IS NOT NULL AND (NEW.employee_id IS DISTINCT FROM OLD.employee_id OR NEW.session_id IS DISTINCT FROM OLD.session_id))
 THEN RAISE EXCEPTION 'Authorization identity or decision is immutable'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION dpg_agent_private.guard_oauth_pending_identity() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_oauth_pending_identity BEFORE UPDATE ON dpg_agent_private.oauth_pending_authorizations
 FOR EACH ROW EXECUTE FUNCTION dpg_agent_private.guard_oauth_pending_identity();
