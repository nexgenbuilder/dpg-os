grant usage on schema auth to dpg_agent_metadata;
--> statement-breakpoint
grant select(id,deleted_at,is_anonymous,banned_until) on auth.users to dpg_agent_metadata;
--> statement-breakpoint
grant select(id,user_id,not_after,created_at) on auth.sessions to dpg_agent_metadata;
--> statement-breakpoint
grant usage on schema public to dpg_agent_metadata;
--> statement-breakpoint
grant select(user_id,role) on public.user_roles to dpg_agent_metadata;
--> statement-breakpoint
create policy dpg_agent_metadata_owner_lookup on public.user_roles
  for select to dpg_agent_metadata using (role::text='owner_admin');
