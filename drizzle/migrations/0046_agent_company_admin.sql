-- Append-only administrative disconnect history, separate from agent executions.
CREATE TABLE dpg_agent_private.connection_admin_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 connection_id uuid NOT NULL,
 previous_revision integer NOT NULL CHECK(previous_revision>0),
 action text NOT NULL CHECK(action='disconnect'),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 300),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(connection_id,employee_id) REFERENCES dpg_agent_private.connections(id,employee_id),
 UNIQUE(connection_id,previous_revision,action)
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.connection_admin_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.connection_admin_events FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT,INSERT ON dpg_agent_private.connection_admin_events TO dpg_agent_metadata;
GRANT USAGE,SELECT ON SEQUENCE dpg_agent_private.connection_admin_events_id_seq TO dpg_agent_metadata;
CREATE POLICY metadata_admin_events_read ON dpg_agent_private.connection_admin_events FOR SELECT TO dpg_agent_metadata USING(true);
CREATE POLICY metadata_admin_events_insert ON dpg_agent_private.connection_admin_events FOR INSERT TO dpg_agent_metadata WITH CHECK(true);
