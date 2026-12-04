-- Opaque authorization codes and immutable client/resource bindings.
-- Only the trusted metadata runtime may insert or consume codes.
CREATE TABLE dpg_agent_private.oauth_authorization_codes (
 digest text PRIMARY KEY CHECK(digest ~ '^[0-9a-f]{64}$'),
 employee_id uuid NOT NULL,
 client_id text NOT NULL CHECK(char_length(client_id) BETWEEN 1 AND 512),
 redirect_uri text NOT NULL CHECK(char_length(redirect_uri) BETWEEN 1 AND 2048),
 resource text NOT NULL CHECK(char_length(resource) BETWEEN 1 AND 2048),
 challenge text NOT NULL CHECK(challenge ~ '^[A-Za-z0-9_-]{43}$'),
 scope text NOT NULL CHECK(scope='work.read'),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 connection_id uuid UNIQUE,
 FOREIGN KEY(connection_id,employee_id) REFERENCES dpg_agent_private.connections(id,employee_id),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '2 minutes'),
 CHECK((consumed_at IS NULL AND connection_id IS NULL) OR
       (consumed_at IS NOT NULL AND connection_id IS NOT NULL AND consumed_at>=created_at AND consumed_at<expires_at))
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.oauth_authorization_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.oauth_authorization_codes FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT,INSERT ON dpg_agent_private.oauth_authorization_codes TO dpg_agent_metadata;
GRANT UPDATE(consumed_at,connection_id) ON dpg_agent_private.oauth_authorization_codes TO dpg_agent_metadata;
CREATE POLICY metadata_oauth_code_read ON dpg_agent_private.oauth_authorization_codes FOR SELECT TO dpg_agent_metadata USING(true);
CREATE POLICY metadata_oauth_code_insert ON dpg_agent_private.oauth_authorization_codes FOR INSERT TO dpg_agent_metadata
 WITH CHECK(consumed_at IS NULL AND connection_id IS NULL);
CREATE POLICY metadata_oauth_code_consume ON dpg_agent_private.oauth_authorization_codes FOR UPDATE TO dpg_agent_metadata
 USING(consumed_at IS NULL AND connection_id IS NULL)
 WITH CHECK(consumed_at IS NOT NULL AND connection_id IS NOT NULL);
