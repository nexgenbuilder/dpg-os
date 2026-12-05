-- Lovable Cloud HTTPS bridge for the designated owner pilot.
-- This RPC accepts only fixed metadata operations. No dynamic SQL, arbitrary
-- table access, business data, or client-selected identities. Every operation
-- is scoped to the active, database-designated owner. Atomic operations retain
-- the transaction boundaries of the native PostgreSQL stores.
-- Managed Cloud retains column grants but restricts USAGE on auth. Keep
-- identity verification in one private administrator-owned boolean function.
-- It has no dynamic SQL, no returned auth records, and no business-data
-- operations. The designated owner is checked for every call. Do not grant
-- auth schema access to the metadata/runtime roles.
CREATE FUNCTION dpg_agent_private.verify_cloud_owner_identity(
  p_owner uuid,p_session uuid,p_require_session boolean
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path='' SET row_security=on AS $identity$
 SELECT coalesce(
   p_owner IS NOT NULL AND p_require_session IS NOT NULL
   AND EXISTS (
     SELECT 1 FROM dpg_agent_private.pilot_owner o
     JOIN auth.users u ON u.id=o.employee_id
     JOIN public.profiles p ON p.id=u.id AND p.is_active
     JOIN public.user_roles r ON r.user_id=u.id AND r.role::text='owner_admin'
     WHERE o.employee_id=p_owner AND u.deleted_at IS NULL
       AND NOT coalesce(u.is_anonymous,false)
       AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
   )
   AND (NOT p_require_session OR (
     p_session IS NOT NULL AND EXISTS (
       SELECT 1 FROM auth.sessions s
       WHERE s.id=p_session AND s.user_id=p_owner
         AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
         AND s.created_at BETWEEN statement_timestamp()-interval '15 minutes' AND statement_timestamp()
     )
   )),false);
$identity$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION dpg_agent_private.verify_cloud_owner_identity(uuid,uuid,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION dpg_agent_private.verify_cloud_owner_identity(uuid,uuid,boolean)
 TO dpg_agent_metadata;
--> statement-breakpoint
CREATE FUNCTION public.dpg_owner_agent_bridge(p_owner uuid,p_operation text,p_args jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='' SET row_security=on AS $bridge$
DECLARE
  v_id uuid;
  v_connection uuid;
  v_revision integer;
  v_now timestamptz := statement_timestamp();
  v_expires timestamptz;
  v_scopes text[];
  v_credential uuid;
  v_digest text;
  v_count integer;
  v_result jsonb;
BEGIN
  IF p_owner IS NULL OR p_operation IS NULL OR p_args IS NULL
     OR jsonb_typeof(p_args)<>'object' OR octet_length(p_args::text)>65536 THEN
    RAISE EXCEPTION 'Invalid owner bridge request' USING ERRCODE='22023';
  END IF;
  IF NOT dpg_agent_private.verify_cloud_owner_identity(p_owner,NULL,false) THEN
    IF p_operation IN ('owner','session','health') THEN RETURN 'false'::jsonb; END IF;
    RAISE EXCEPTION 'Owner bridge unavailable' USING ERRCODE='42501';
  END IF;

  IF p_operation IN ('health','owner') THEN
    RETURN 'true'::jsonb;
  ELSIF p_operation='session' THEN
    RETURN to_jsonb(dpg_agent_private.verify_cloud_owner_identity(p_owner,(p_args->>'sessionId')::uuid,true));
  ELSIF p_operation='snapshot' THEN
    -- Durable/OAuth connections are intentionally not administered by this
    -- owner-only legacy pilot. Do not hide them or imply they can be managed.
    IF EXISTS (SELECT 1 FROM dpg_agent_private.durable_consents WHERE employee_id=p_owner) THEN
      RAISE EXCEPTION 'Durable owner connections require their original runtime' USING ERRCODE='55000';
    END IF;
    RETURN jsonb_build_object(
      'connections',coalesce((
        SELECT jsonb_agg(to_jsonb(q)-'created_at' ORDER BY q.created_at DESC,q.id)
        FROM (
          SELECT c.id,c.label,c.provider,c.scopes,c.status,c.created_at,
            floor(extract(epoch from c.expires_at)*1000) AS "expiresAt",
            floor(extract(epoch from d.expires_at)*1000) AS "delegationExpiresAt",
            floor(extract(epoch from p.first_seen_at)*1000) AS "firstSeenAt",
            floor(extract(epoch from p.last_seen_at)*1000) AS "lastSeenAt",
            floor(extract(epoch from (SELECT max(k.expires_at)
              FROM dpg_agent_private.credentials k WHERE k.connection_id=c.id AND k.revoked_at IS NULL))*1000) AS "credentialExpiresAt"
          FROM dpg_agent_private.connections c
          LEFT JOIN dpg_agent_private.delegations d ON d.connection_id=c.id
            AND d.employee_id=c.employee_id AND d.connection_revision=c.revision
            AND d.expires_at>v_now AND c.status='active' AND c.expires_at>v_now
          LEFT JOIN dpg_agent_private.connection_contacts p ON p.connection_id=c.id
            AND p.employee_id=c.employee_id AND p.connection_revision=c.revision
          WHERE c.employee_id=p_owner ORDER BY c.created_at DESC,c.id LIMIT 100
        ) q),'[]'::jsonb),
      'activity',coalesce((
        SELECT jsonb_agg(to_jsonb(q)-'event_id' ORDER BY q."createdAt" DESC,q.event_id DESC)
        FROM (
          SELECT execution_id AS "executionId",connection_id AS "connectionId",
            operation,phase,created_at AS "createdAt",id AS event_id
          FROM dpg_agent_private.execution_events WHERE employee_id=p_owner
          ORDER BY created_at DESC,id DESC LIMIT 100
        ) q),'[]'::jsonb)
    );
  ELSIF p_operation='credential' THEN
    SELECT jsonb_build_object(
      'connection',jsonb_build_object('id',c.id,'employeeId',c.employee_id,'provider',c.provider,
        'label',c.label,'scopes',c.scopes,'status',c.status,'revision',c.revision,
        'expiresAt',floor(extract(epoch from c.expires_at)*1000)),
      'credential',jsonb_build_object('id',k.id,'connectionId',k.connection_id,'digest',k.digest,
        'expiresAt',floor(extract(epoch from k.expires_at)*1000),
        'revokedAt',floor(extract(epoch from k.revoked_at)*1000)))
    INTO v_result
    FROM dpg_agent_private.credentials k JOIN dpg_agent_private.connections c ON c.id=k.connection_id
    WHERE k.id=(p_args->>'id')::uuid AND c.employee_id=p_owner
      AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id);
    RETURN v_result;
  END IF;

  v_connection := (p_args->>'connectionId')::uuid;
  IF p_operation='connection' THEN
    SELECT jsonb_build_object('id',c.id,'employeeId',c.employee_id,'provider',c.provider,
      'label',c.label,'scopes',c.scopes,'status',c.status,'revision',c.revision,
      'expiresAt',floor(extract(epoch from c.expires_at)*1000)) INTO v_result
    FROM dpg_agent_private.connections c WHERE c.id=v_connection AND c.employee_id=p_owner
      AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id);
    RETURN v_result;
  ELSIF p_operation='is_durable' THEN
    RETURN to_jsonb(EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g
      WHERE g.connection_id=v_connection AND g.employee_id=p_owner));
  ELSIF p_operation='create' THEN
    v_expires := (p_args->>'expiresAt')::timestamptz;
    v_credential := (p_args->>'credentialId')::uuid;
    v_digest := p_args->>'digest';
    SELECT array_agg(DISTINCT value) INTO v_scopes FROM jsonb_array_elements_text(p_args->'scopes');
    IF v_connection IS NULL OR v_credential IS NULL OR v_digest IS NULL
      OR v_digest !~ '^[0-9a-f]{64}$' OR v_expires IS NULL
      OR v_expires<=v_now OR v_expires>v_now+interval '30 days'
      OR coalesce(cardinality(v_scopes),0)=0
      OR NOT (v_scopes <@ ARRAY['crm.read','projects.read','finance.read','work.read']::text[]) THEN
      RAISE EXCEPTION 'Invalid owner credential request' USING ERRCODE='22023';
    END IF;
    INSERT INTO dpg_agent_private.connections(id,employee_id,provider,label,scopes,status,expires_at,revision)
      VALUES(v_connection,p_owner,p_args->>'provider',p_args->>'label',v_scopes,'active',v_expires,1);
    INSERT INTO dpg_agent_private.credentials(id,connection_id,digest,expires_at)
      VALUES(v_credential,v_connection,v_digest,v_expires);
    RETURN 'true'::jsonb;
  ELSIF p_operation IN ('revoke','rotate') THEN
    v_revision := (p_args->>'revision')::integer;
    IF p_operation='rotate' THEN
      v_expires := (p_args->>'expiresAt')::timestamptz;
      v_credential := (p_args->>'credentialId')::uuid;
      v_digest := p_args->>'digest';
      IF v_expires IS NULL OR v_expires<=v_now OR v_expires>v_now+interval '30 days'
        OR v_credential IS NULL OR v_digest IS NULL OR v_digest !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid rotation' USING ERRCODE='22023';
      END IF;
      UPDATE dpg_agent_private.connections c SET revision=revision+1
        WHERE c.id=v_connection AND c.employee_id=p_owner AND c.revision=v_revision
          AND c.status='active' AND c.expires_at>v_now AND c.expires_at>=v_expires
          AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id)
        RETURNING c.id INTO v_id;
    ELSE
      UPDATE dpg_agent_private.connections c SET status='revoked',revision=revision+1
        WHERE c.id=v_connection AND c.employee_id=p_owner AND c.revision=v_revision AND c.status<>'revoked'
          AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id)
        RETURNING c.id INTO v_id;
    END IF;
    IF v_id IS NULL THEN RETURN 'false'::jsonb; END IF;
    DELETE FROM dpg_agent_private.delegations WHERE connection_id=v_connection;
    UPDATE dpg_agent_private.credentials SET revoked_at=v_now WHERE connection_id=v_connection AND revoked_at IS NULL;
    IF p_operation='rotate' THEN
      INSERT INTO dpg_agent_private.credentials(id,connection_id,digest,expires_at)
        VALUES(v_credential,v_connection,v_digest,v_expires);
    END IF;
    RETURN 'true'::jsonb;
  ELSIF p_operation='delegation_save' THEN
    v_revision := (p_args->>'revision')::integer;
    v_expires := (p_args->>'expiresAt')::timestamptz;
    SELECT c.id INTO v_id FROM dpg_agent_private.connections c
      WHERE c.id=v_connection AND c.employee_id=p_owner AND c.revision=v_revision AND c.status='active'
        AND c.expires_at>=v_expires AND v_expires>v_now AND v_expires<=v_now+interval '15 minutes'
        AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id)
      FOR UPDATE;
    IF v_id IS NULL OR NOT dpg_agent_private.verify_cloud_owner_identity(
      p_owner,(p_args->>'sessionId')::uuid,true
    ) THEN RETURN 'false'::jsonb; END IF;
    INSERT INTO dpg_agent_private.delegations AS d
      (connection_id,employee_id,session_id,connection_revision,ciphertext,expires_at)
      VALUES(v_connection,p_owner,(p_args->>'sessionId')::uuid,v_revision,p_args->>'ciphertext',v_expires)
      ON CONFLICT(connection_id) DO UPDATE SET session_id=excluded.session_id,
        connection_revision=excluded.connection_revision,ciphertext=excluded.ciphertext,
        expires_at=excluded.expires_at,updated_at=v_now WHERE d.employee_id=excluded.employee_id
      RETURNING connection_id INTO v_id;
    RETURN to_jsonb(v_id IS NOT NULL);
  ELSIF p_operation='delegation_get' THEN
    SELECT jsonb_build_object('connectionId',d.connection_id,'employeeId',d.employee_id,
      'sessionId',d.session_id,'ciphertext',d.ciphertext,
      'expiresAt',floor(extract(epoch from d.expires_at)*1000)) INTO v_result
    FROM dpg_agent_private.delegations d JOIN dpg_agent_private.connections c
      ON c.id=d.connection_id AND c.employee_id=d.employee_id
    WHERE d.connection_id=v_connection AND d.employee_id=p_owner AND d.expires_at>v_now
      AND c.expires_at>v_now AND c.status='active' AND c.revision=d.connection_revision
      AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id);
    RETURN v_result;
  ELSIF p_operation='budget' THEN
    INSERT INTO dpg_agent_private.request_buckets AS b(connection_id,bucket_start,request_count)
      SELECT c.id,date_trunc('minute',v_now),1 FROM dpg_agent_private.connections c
      WHERE c.id=v_connection AND c.employee_id=p_owner AND c.status='active' AND c.expires_at>v_now
        AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id)
      ON CONFLICT(connection_id,bucket_start) DO UPDATE SET request_count=b.request_count+1
      WHERE b.request_count<60 RETURNING request_count INTO v_count;
    RETURN to_jsonb(v_count IS NOT NULL);
  ELSIF p_operation='audit' THEN
    IF coalesce(p_args->>'operation','') NOT IN ('business_snapshot','sales_pipeline','project_financials')
      OR coalesce(p_args->>'phase','') NOT IN ('started','completed','failed') THEN
      RAISE EXCEPTION 'Invalid audit operation' USING ERRCODE='22023';
    END IF;
    INSERT INTO dpg_agent_private.execution_events(execution_id,connection_id,employee_id,operation,phase)
      SELECT (p_args->>'executionId')::uuid,v_connection,p_owner,p_args->>'operation',p_args->>'phase'
      WHERE ((p_args->>'phase'='started' AND EXISTS(
        SELECT 1 FROM dpg_agent_private.connections c WHERE c.id=v_connection AND c.employee_id=p_owner
          AND c.status='active' AND c.expires_at>v_now
          AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id)))
        OR (p_args->>'phase' IN ('completed','failed') AND EXISTS(
          SELECT 1 FROM dpg_agent_private.execution_events e
          WHERE e.execution_id=(p_args->>'executionId')::uuid AND e.connection_id=v_connection
            AND e.employee_id=p_owner AND e.operation=p_args->>'operation' AND e.phase='started')));
    GET DIAGNOSTICS v_count=ROW_COUNT;
    RETURN to_jsonb(v_count=1);
  ELSIF p_operation='contact' THEN
    INSERT INTO dpg_agent_private.connection_contacts AS p
      (connection_id,employee_id,connection_revision,first_seen_at,last_seen_at)
      SELECT c.id,c.employee_id,c.revision,v_now,v_now
      FROM dpg_agent_private.connections c
      WHERE c.id=v_connection AND c.employee_id=p_owner AND c.revision=(p_args->>'revision')::integer
        AND c.status='active' AND c.expires_at>v_now
        AND NOT EXISTS(SELECT 1 FROM dpg_agent_private.durable_consents g WHERE g.connection_id=c.id)
        AND EXISTS(SELECT 1 FROM dpg_agent_private.credentials k WHERE k.connection_id=c.id
          AND k.revoked_at IS NULL AND k.expires_at>v_now)
      ON CONFLICT(connection_id) DO UPDATE SET
        connection_revision=excluded.connection_revision,
        first_seen_at=CASE WHEN p.connection_revision=excluded.connection_revision THEN least(p.first_seen_at,excluded.first_seen_at) ELSE excluded.first_seen_at END,
        last_seen_at=CASE WHEN p.connection_revision=excluded.connection_revision THEN greatest(p.last_seen_at,excluded.last_seen_at) ELSE excluded.last_seen_at END
      WHERE p.employee_id=excluded.employee_id AND p.connection_revision<=excluded.connection_revision;
    RETURN 'true'::jsonb;
  ELSE
    RAISE EXCEPTION 'Unknown owner bridge operation' USING ERRCODE='22023';
  END IF;
END;
$bridge$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.dpg_owner_agent_bridge(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.dpg_owner_agent_bridge(uuid,text,jsonb) TO service_role;
--> statement-breakpoint
-- Install using the same scoped owner-transfer procedure verified in 0049.
-- Do not leave the function owned by postgres or grant the runtime broad access.
DO $owner_bridge_transfer$
DECLARE
  needs_set boolean := NOT pg_has_role(current_user,'dpg_agent_metadata','SET');
  needs_create boolean := NOT has_schema_privilege('dpg_agent_metadata','public','CREATE');
BEGIN
  IF needs_set THEN
    EXECUTE format('GRANT dpg_agent_metadata TO %I WITH SET TRUE, INHERIT FALSE',current_user);
  END IF;
  IF needs_create THEN GRANT CREATE ON SCHEMA public TO dpg_agent_metadata; END IF;
  ALTER FUNCTION public.dpg_owner_agent_bridge(uuid,text,jsonb) OWNER TO dpg_agent_metadata;
  IF needs_create THEN REVOKE CREATE ON SCHEMA public FROM dpg_agent_metadata; END IF;
  IF needs_set THEN
    EXECUTE format('REVOKE SET OPTION FOR dpg_agent_metadata FROM %I',current_user);
    IF pg_has_role(current_user,'dpg_agent_metadata','SET') THEN
      RAISE EXCEPTION 'Temporary metadata SET privilege not removed';
    END IF;
  END IF;
END;
$owner_bridge_transfer$;
--> statement-breakpoint
DO $owner_bridge_security$
DECLARE
  f oid := 'public.dpg_owner_agent_bridge(uuid,text,jsonb)'::regprocedure;
  identity_f oid := 'dpg_agent_private.verify_cloud_owner_identity(uuid,uuid,boolean)'::regprocedure;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
      WHERE p.oid=f AND r.rolname='dpg_agent_metadata' AND p.prosecdef
        AND NOT(r.rolsuper OR r.rolbypassrls OR r.rolcanlogin OR r.rolcreaterole))
    OR has_function_privilege('anon',f,'EXECUTE')
    OR has_function_privilege('authenticated',f,'EXECUTE')
    OR NOT has_function_privilege('service_role',f,'EXECUTE')
    OR has_any_column_privilege('dpg_agent_metadata','public.tasks','SELECT')
    OR has_function_privilege('anon',identity_f,'EXECUTE')
    OR has_function_privilege('authenticated',identity_f,'EXECUTE')
    OR has_function_privilege('service_role',identity_f,'EXECUTE')
    OR NOT has_function_privilege('dpg_agent_metadata',identity_f,'EXECUTE')
    OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner
      WHERE p.oid=identity_f AND p.prosecdef AND r.rolname NOT IN ('dpg_agent_metadata','dpg_agent_runtime','anon','authenticated','service_role')
        AND has_schema_privilege(r.rolname,'auth','USAGE')
        AND has_column_privilege(r.rolname,'auth.users','id','SELECT')
        AND has_column_privilege(r.rolname,'auth.sessions','id','SELECT')) THEN
    RAISE EXCEPTION 'Owner HTTPS bridge security check failed';
  END IF;
END;
$owner_bridge_security$;
--> statement-breakpoint
NOTIFY pgrst, 'reload schema';
