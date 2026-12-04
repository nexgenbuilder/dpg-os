-- Verified credential contact, separate from authorization and activity.
CREATE TABLE dpg_agent_private.connection_contacts (
 connection_id uuid PRIMARY KEY,
 employee_id uuid NOT NULL,
 connection_revision integer NOT NULL CHECK(connection_revision>0),
 first_seen_at timestamptz NOT NULL,
 last_seen_at timestamptz NOT NULL CHECK(last_seen_at>=first_seen_at),
 FOREIGN KEY(connection_id,employee_id) REFERENCES dpg_agent_private.connections(id,employee_id)
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.connection_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.connection_contacts FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT,INSERT ON dpg_agent_private.connection_contacts TO dpg_agent_metadata;
GRANT UPDATE(connection_revision,first_seen_at,last_seen_at) ON dpg_agent_private.connection_contacts TO dpg_agent_metadata;
CREATE POLICY metadata_connection_contacts ON dpg_agent_private.connection_contacts
 FOR ALL TO dpg_agent_metadata USING(true) WITH CHECK(true);
