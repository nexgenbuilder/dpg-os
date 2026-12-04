-- Explicit team pilot enrollment, managed only by the trusted platform administrator.
-- Do not enroll employees by job title or give the runtime enrollment mutation rights.
CREATE TABLE dpg_agent_private.enrolled_employees (
 employee_id uuid PRIMARY KEY,
 enabled boolean NOT NULL DEFAULT false,
 enrolled_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE dpg_agent_private.enrolled_employees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dpg_agent_private.enrolled_employees FROM PUBLIC,anon,authenticated,dpg_agent_metadata;
GRANT SELECT(employee_id,enabled) ON dpg_agent_private.enrolled_employees TO dpg_agent_metadata;
CREATE POLICY metadata_enrolled_employee ON dpg_agent_private.enrolled_employees FOR SELECT TO dpg_agent_metadata USING(enabled);
--> statement-breakpoint
ALTER POLICY metadata_owner_profile ON public.profiles USING
 (is_active AND (id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner) OR id IN (SELECT employee_id FROM dpg_agent_private.enrolled_employees WHERE enabled)));
--> statement-breakpoint
ALTER POLICY dpg_agent_metadata_owner_lookup ON public.user_roles USING
 ((role::text='owner_admin' AND user_id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner))
 OR (role::text<>'owner_admin' AND user_id IN (SELECT employee_id FROM dpg_agent_private.enrolled_employees WHERE enabled)));
--> statement-breakpoint
ALTER POLICY metadata_owner_identity ON auth.users USING
 (id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner) OR id IN (SELECT employee_id FROM dpg_agent_private.enrolled_employees WHERE enabled));
--> statement-breakpoint
ALTER POLICY metadata_owner_session ON auth.sessions USING
 ((user_id IN (SELECT employee_id FROM dpg_agent_private.pilot_owner) OR user_id IN (SELECT employee_id FROM dpg_agent_private.enrolled_employees WHERE enabled))
 AND created_at BETWEEN now()-interval '15 minutes' AND now() AND (not_after IS NULL OR not_after>now()));
