-- Narrow durable read bridge for one existing business operation.
-- No human JWT, service role, or membership in authenticated is needed.
-- Install only with an authorized migration owner able to create/own roles.
CREATE ROLE dpg_agent_work_reader NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
--> statement-breakpoint
GRANT USAGE ON SCHEMA dpg_agent_private,public,auth TO dpg_agent_work_reader;
GRANT SELECT(id,employee_id,revision,status,scopes) ON dpg_agent_private.connections TO dpg_agent_work_reader;
GRANT SELECT(connection_id,employee_id,security_revision,scopes,revoked_at) ON dpg_agent_private.durable_consents TO dpg_agent_work_reader;
GRANT SELECT(id,connection_id,security_revision,access_digest,access_expires_at,consumed_at,revoked_at) ON dpg_agent_private.renewable_credentials TO dpg_agent_work_reader;
GRANT SELECT(employee_id) ON dpg_agent_private.pilot_owner TO dpg_agent_work_reader;
GRANT SELECT(employee_id,enabled) ON dpg_agent_private.enrolled_employees TO dpg_agent_work_reader;
GRANT SELECT(id,deleted_at,is_anonymous,banned_until) ON auth.users TO dpg_agent_work_reader;
GRANT SELECT(id,is_active) ON public.profiles TO dpg_agent_work_reader;
GRANT SELECT(user_id,role) ON public.user_roles TO dpg_agent_work_reader;
GRANT SELECT(id,title,assigned_to,status,priority,due_at,related_type,related_id,related_label) ON public.tasks TO dpg_agent_work_reader;
GRANT INSERT(execution_id,connection_id,employee_id,operation,phase) ON dpg_agent_private.execution_events TO dpg_agent_work_reader;
GRANT USAGE ON SEQUENCE dpg_agent_private.execution_events_id_seq TO dpg_agent_work_reader;
--> statement-breakpoint
CREATE POLICY work_reader_connections ON dpg_agent_private.connections FOR SELECT TO dpg_agent_work_reader USING(true);
CREATE POLICY work_reader_consents ON dpg_agent_private.durable_consents FOR SELECT TO dpg_agent_work_reader USING(revoked_at IS NULL);
CREATE POLICY work_reader_credentials ON dpg_agent_private.renewable_credentials FOR SELECT TO dpg_agent_work_reader USING(revoked_at IS NULL AND consumed_at IS NULL);
CREATE POLICY work_reader_owner ON dpg_agent_private.pilot_owner FOR SELECT TO dpg_agent_work_reader USING(true);
CREATE POLICY work_reader_enrollment ON dpg_agent_private.enrolled_employees FOR SELECT TO dpg_agent_work_reader USING(enabled);
CREATE POLICY work_reader_auth ON auth.users FOR SELECT TO dpg_agent_work_reader USING(deleted_at IS NULL AND NOT coalesce(is_anonymous,false));
CREATE POLICY work_reader_profile ON public.profiles FOR SELECT TO dpg_agent_work_reader USING(is_active);
CREATE POLICY work_reader_roles ON public.user_roles FOR SELECT TO dpg_agent_work_reader USING(true);
CREATE POLICY work_reader_own_tasks ON public.tasks FOR SELECT TO dpg_agent_work_reader
 USING(assigned_to::text=current_setting('dpg.agent_work_employee',true));
CREATE POLICY work_reader_audit ON dpg_agent_private.execution_events FOR INSERT TO dpg_agent_work_reader
 WITH CHECK(operation='my_work_summary' AND employee_id::text=current_setting('dpg.agent_work_employee',true));
--> statement-breakpoint
-- SECURITY DEFINER is deliberately owned by a constrained NOLOGIN role,
-- never postgres or service_role. It does not bypass RLS. Only the trusted
-- metadata server can invoke it. The opaque access credential is verified
-- against private storage rather than pretending to have auth.uid().
CREATE FUNCTION dpg_agent_private.read_durable_my_work(p_credential uuid,p_digest text,p_execution uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path='' SET row_security=on AS $$
DECLARE
 v_employee uuid;
 v_connection uuid;
 v_rows jsonb;
 v_count integer;
 -- Managed PostgreSQL does not permit a non-superuser to persist an
 -- arbitrary custom GUC in a function SET clause. Capture the caller's
 -- context and restore it after the scoped work; errors roll back local SETs.
 v_previous_employee text := current_setting('dpg.agent_work_employee',true);
BEGIN
 SELECT c.employee_id,c.id INTO v_employee,v_connection
 FROM dpg_agent_private.renewable_credentials k
 JOIN dpg_agent_private.connections c ON c.id=k.connection_id AND c.revision=k.security_revision
 JOIN dpg_agent_private.durable_consents g ON g.connection_id=c.id AND g.employee_id=c.employee_id AND g.security_revision=c.revision
 JOIN auth.users u ON u.id=c.employee_id
 JOIN public.profiles p ON p.id=c.employee_id
 WHERE k.id=p_credential AND k.access_digest=p_digest
 AND k.consumed_at IS NULL AND k.revoked_at IS NULL AND k.access_expires_at>clock_timestamp()
 AND c.status='active' AND g.revoked_at IS NULL AND 'work.read'=ANY(c.scopes) AND 'work.read'=ANY(g.scopes)
 AND p.is_active AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
 AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
 AND (EXISTS(SELECT 1 FROM dpg_agent_private.pilot_owner o JOIN public.user_roles r ON r.user_id=o.employee_id
        WHERE o.employee_id=c.employee_id AND r.role::text='owner_admin')
   OR EXISTS(SELECT 1 FROM dpg_agent_private.enrolled_employees e JOIN public.user_roles r ON r.user_id=e.employee_id
        WHERE e.employee_id=c.employee_id AND e.enabled AND r.role::text IN ('business_development','sales_rep','project_manager','accounting','estimator','field')));
 IF NOT FOUND THEN RETURN NULL; END IF;
 PERFORM set_config('dpg.agent_work_employee',v_employee::text,true);
 INSERT INTO dpg_agent_private.execution_events(execution_id,connection_id,employee_id,operation,phase)
 VALUES(p_execution,v_connection,v_employee,'my_work_summary','started');
 SELECT count(*)::integer,coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.id),'[]'::jsonb)
 INTO v_count,v_rows FROM (
  SELECT id,title,assigned_to,status::text AS status,priority::text AS priority,due_at,related_type,related_id,related_label
  FROM public.tasks WHERE assigned_to=v_employee AND status::text IN ('OPEN','IN_PROGRESS')
  ORDER BY id LIMIT 20001
 ) q;
 IF v_count>20000 THEN RAISE EXCEPTION 'Complete report exceeds row limit'; END IF;
 INSERT INTO dpg_agent_private.execution_events(execution_id,connection_id,employee_id,operation,phase)
 VALUES(p_execution,v_connection,v_employee,'my_work_summary','completed');
 PERFORM set_config('dpg.agent_work_employee',coalesce(v_previous_employee,''),true);
 RETURN jsonb_build_object('employeeId',v_employee,'connectionId',v_connection,'rows',v_rows);
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION dpg_agent_private.read_durable_my_work(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
-- Grant execution while the installer still owns the function.
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_durable_my_work(uuid,text,uuid) TO dpg_agent_metadata;
GRANT CREATE ON SCHEMA dpg_agent_private TO dpg_agent_work_reader;
-- PostgreSQL 16+ grants CREATEROLE installers ADMIN but not SET by default.
-- Temporarily grant SET only to the installer, never the runtime or API roles.
DO $work_reader_owner_transfer$
DECLARE needs_set boolean := NOT pg_has_role(current_user,'dpg_agent_work_reader','SET');
BEGIN
 IF needs_set THEN
  EXECUTE format('GRANT dpg_agent_work_reader TO %I WITH SET TRUE, INHERIT FALSE',current_user);
 END IF;
 ALTER FUNCTION dpg_agent_private.read_durable_my_work(uuid,text,uuid) OWNER TO dpg_agent_work_reader;
 IF needs_set THEN
  EXECUTE format('REVOKE SET OPTION FOR dpg_agent_work_reader FROM %I',current_user);
  IF pg_has_role(current_user,'dpg_agent_work_reader','SET') THEN
   RAISE EXCEPTION 'Temporary work reader SET privilege was not removed';
  END IF;
 END IF;
END;
$work_reader_owner_transfer$;
REVOKE CREATE ON SCHEMA dpg_agent_private FROM dpg_agent_work_reader;
