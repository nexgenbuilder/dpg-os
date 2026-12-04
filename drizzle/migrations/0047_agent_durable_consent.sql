-- Durable consent contains no secrets and does not itself grant data access.
-- Historical grants remain attributable to the exact security revision.
CREATE TABLE dpg_agent_private.durable_consents (
 connection_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 security_revision integer NOT NULL CHECK(security_revision>0),
 scopes text[] NOT NULL CHECK(cardinality(scopes)>0),
 granted_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 revoked_at timestamptz,
 PRIMARY KEY(connection_id,security_revision),
 FOREIGN KEY(connection_id,employee_id) REFERENCES dpg_agent_private.connections(id,employee_id),
 CHECK(revoked_at IS NULL OR revoked_at>=granted_at)
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.durable_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.durable_consents FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT,INSERT ON dpg_agent_private.durable_consents TO dpg_agent_metadata;
GRANT UPDATE(revoked_at) ON dpg_agent_private.durable_consents TO dpg_agent_metadata;
CREATE POLICY metadata_durable_consent_read ON dpg_agent_private.durable_consents FOR SELECT TO dpg_agent_metadata USING(true);
CREATE POLICY metadata_durable_consent_insert ON dpg_agent_private.durable_consents FOR INSERT TO dpg_agent_metadata WITH CHECK(revoked_at IS NULL);
CREATE POLICY metadata_durable_consent_revoke ON dpg_agent_private.durable_consents FOR UPDATE TO dpg_agent_metadata
 USING(revoked_at IS NULL) WITH CHECK(revoked_at IS NOT NULL);
--> statement-breakpoint
-- All existing disconnect and manual rotation paths update the connection
-- first. The invoker trigger invalidates consent in the same transaction.
-- Future routine credential renewal MUST NOT change security revision.
CREATE FUNCTION dpg_agent_private.invalidate_durable_consent()
 RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NEW.revision IS DISTINCT FROM OLD.revision OR NEW.status IS DISTINCT FROM OLD.status OR NEW.scopes IS DISTINCT FROM OLD.scopes THEN
  UPDATE dpg_agent_private.durable_consents
  SET revoked_at=greatest(granted_at,clock_timestamp())
  WHERE connection_id=OLD.id AND employee_id=OLD.employee_id AND revoked_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION dpg_agent_private.invalidate_durable_consent() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER invalidate_durable_consent AFTER UPDATE OF revision,status,scopes
 ON dpg_agent_private.connections FOR EACH ROW EXECUTE FUNCTION dpg_agent_private.invalidate_durable_consent();
