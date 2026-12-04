-- Independent renewable credential generations. Only opaque digests are stored.
-- This table is not reachable from either public agent transport.
CREATE TABLE dpg_agent_private.renewable_credentials (
 id uuid PRIMARY KEY,
 connection_id uuid NOT NULL,
 security_revision integer NOT NULL CHECK(security_revision>0),
 generation integer NOT NULL CHECK(generation>0),
 refresh_digest text NOT NULL CHECK(refresh_digest ~ '^[0-9a-f]{64}$'),
 access_digest text NOT NULL CHECK(access_digest ~ '^[0-9a-f]{64}$'),
 access_expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 consumed_at timestamptz,
 revoked_at timestamptz,
 FOREIGN KEY(connection_id,security_revision) REFERENCES dpg_agent_private.durable_consents(connection_id,security_revision),
 UNIQUE(connection_id,security_revision,generation),
 CHECK(access_expires_at>created_at),
 CHECK(consumed_at IS NULL OR consumed_at>=created_at),
 CHECK(revoked_at IS NULL OR revoked_at>=created_at)
);
--> statement-breakpoint
CREATE UNIQUE INDEX one_current_renewable_generation ON dpg_agent_private.renewable_credentials(connection_id,security_revision)
 WHERE consumed_at IS NULL AND revoked_at IS NULL;
ALTER TABLE dpg_agent_private.renewable_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.renewable_credentials FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT,INSERT ON dpg_agent_private.renewable_credentials TO dpg_agent_metadata;
GRANT UPDATE(consumed_at,revoked_at) ON dpg_agent_private.renewable_credentials TO dpg_agent_metadata;
CREATE POLICY metadata_renewable_read ON dpg_agent_private.renewable_credentials FOR SELECT TO dpg_agent_metadata USING(true);
CREATE POLICY metadata_renewable_insert ON dpg_agent_private.renewable_credentials FOR INSERT TO dpg_agent_metadata WITH CHECK(consumed_at IS NULL AND revoked_at IS NULL);
CREATE POLICY metadata_renewable_update ON dpg_agent_private.renewable_credentials FOR UPDATE TO dpg_agent_metadata
 USING(revoked_at IS NULL) WITH CHECK(consumed_at IS NOT NULL OR revoked_at IS NOT NULL);
