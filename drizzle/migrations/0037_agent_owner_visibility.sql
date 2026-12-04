-- Empty until the platform administrator authorizes one existing employee.
CREATE TABLE dpg_agent_private.pilot_owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  employee_id uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.pilot_owner ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON dpg_agent_private.pilot_owner FROM PUBLIC, anon, authenticated, dpg_agent_metadata;
--> statement-breakpoint
GRANT SELECT(employee_id) ON dpg_agent_private.pilot_owner TO dpg_agent_metadata;
--> statement-breakpoint
CREATE POLICY metadata_designated_owner ON dpg_agent_private.pilot_owner
  FOR SELECT TO dpg_agent_metadata USING (true);
--> statement-breakpoint
GRANT SELECT(id,is_active) ON public.profiles TO dpg_agent_metadata;
--> statement-breakpoint
CREATE POLICY metadata_owner_profile ON public.profiles FOR SELECT TO dpg_agent_metadata
  USING (is_active AND id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner));
--> statement-breakpoint
ALTER POLICY dpg_agent_metadata_owner_lookup ON public.user_roles
  USING (role::text='owner_admin' AND user_id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner));
--> statement-breakpoint
CREATE POLICY metadata_owner_identity ON auth.users FOR SELECT TO dpg_agent_metadata
  USING (id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner));
--> statement-breakpoint
CREATE POLICY metadata_owner_session ON auth.sessions FOR SELECT TO dpg_agent_metadata
  USING (user_id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner)
     AND created_at BETWEEN now()-interval '15 minutes' AND now()
     AND (not_after IS NULL OR not_after>now()));
