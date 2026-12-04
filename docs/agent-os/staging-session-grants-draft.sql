-- REVIEW CANDIDATE ONLY. Run on isolated staging only, after validating auth schema,
-- inherited grants, actual user_roles policies and project session timeout settings.
-- Do not use this as a migration or apply to production.
begin;
grant usage on schema auth to dpg_agent_metadata;
grant select(id,deleted_at,is_anonymous,banned_until) on auth.users to dpg_agent_metadata;
grant select(id,user_id,not_after,created_at) on auth.sessions to dpg_agent_metadata;
grant usage on schema public to dpg_agent_metadata;
grant select(user_id,role) on public.user_roles to dpg_agent_metadata;
create policy dpg_agent_metadata_owner_lookup on public.user_roles
  for select to dpg_agent_metadata using (role::text='owner_admin');
-- If auth.users or auth.sessions have RLS enabled, confirm the narrow role's
-- access through reviewed policies. Never disable RLS to make this work.
-- Inspect all inherited grants on the dedicated login before activation.
commit;
