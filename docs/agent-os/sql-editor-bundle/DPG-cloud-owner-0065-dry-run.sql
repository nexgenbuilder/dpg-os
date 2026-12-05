-- DPG 0065: Lovable Cloud owner-only HTTPS bridge
-- DRY RUN ONLY. Keep final ROLLBACK. Production remains at 65 until accepted and main is synchronized.
-- The original 65 migrations are never replayed or edited.
BEGIN;
SET LOCAL lock_timeout='15s';
LOCK TABLE drizzle.__drizzle_migrations IN ACCESS EXCLUSIVE MODE;
DO $release_guard$
BEGIN
 IF (SELECT count(*) FROM drizzle.__drizzle_migrations)<>65 OR EXISTS ((SELECT hash::text,created_at::bigint FROM drizzle.__drizzle_migrations) EXCEPT ALL (SELECT * FROM (VALUES
 ('b2ef0326c0e718df15f5bac13ddd3a51bd87967f7790e42c9323c5f2453574c5'::text,1789804139926::bigint),
 ('dbd65cfa38ef87d7ec62106346a88e94dfc5e5452e8b45712c1cd27129ba6dc9'::text,1789804209348::bigint),
 ('7e854750da242dc912b8888147cbf6f1ea44dffbf9eca33f4bcf226bf8b993a6'::text,1789804339502::bigint),
 ('4fa962fe07aecae6d3a65ed11741e66d6c0480f89c4cc7a78bc44070bf47c803'::text,1789860000000::bigint),
 ('07a4ad3ee87e108f536249d373a25c51a559a12c42df5cfba8ea8720d7aada67'::text,1789895117341::bigint),
 ('3a7d02762cb4a82a1d13ddaed5d4dbf23f058ec613052ccf43bde58d803c2c33'::text,1789946958314::bigint),
 ('04220e3bf58738ce0651f42322d1574a1f8b3c4f7be364b1105f668c9ef5ec4b'::text,1789990404447::bigint),
 ('51d8773901b18b407c77d2b68a3c91763df484f6a92f140cc1e0fcd02cb3c04e'::text,1790011868438::bigint),
 ('ae2c0473684a0fce6b2daa5f01d720f9d328f359ec7eb4e030e92e40a20fd664'::text,1790132493650::bigint),
 ('78d77df1e8007555ed04149e6356ff7ce07d733417b2a663b6f8f177f8c78961'::text,1791742736929::bigint),
 ('e17054a4235f805d38f7709d0ede7486b73e3b14c9400caf00348f46ea4dbeff'::text,1791747180085::bigint),
 ('1d00fe958af706f57364565b3bfe7ed61acfa54be887f00f50a2c9355230d10d'::text,1791752960572::bigint),
 ('21c92af5d986e3e957646b371ac41121594f4e481f1d4ea0e27c3ff7e7f3ed7f'::text,1791755922332::bigint),
 ('680a99e1509e24274d2bd232d497005dc15e204ef6e094f70ed11e016573c1ae'::text,1791756522348::bigint),
 ('0e3542fa0565853d1bb714943b6ba094a331cd4573a485a42cacf2302db1b941'::text,1791756538447::bigint),
 ('b5076c7d2bda654ddec8ccbf0b2376a654ae6e7f0b00d0657d6beb268dbad7dd'::text,1793086617944::bigint),
 ('3cad3721992887ea7224b7b7cbbab72b5c33ab679ed3d2f9708e1142893472a3'::text,1793087493644::bigint),
 ('2d972de0fee1b3a50f384b7f58f6c2e635b467081e312c6a4a61cf7f8ccf1448'::text,1793090831957::bigint),
 ('a62b12397d7c943487776b4d9d793714303b9804043730a557138ceea909834b'::text,1793094442348::bigint),
 ('214169988be340942bc9b424bf298b243bd3c56f64da9a3904ba5cd5440c6b15'::text,1793099239680::bigint),
 ('1c5b46b31b42a2950b15c05f3081644279ef3f23fcdad0bfd23e3c20f816d2b0'::text,1793100655673::bigint),
 ('6c64b40f542ec1d545acd45d42bb02ad5cc09bf618affa36706658ed0d5f917f'::text,1793102134118::bigint),
 ('67842ed0dd472ff3ada90e7716686508714f06f0c6c19e08a4a40f7467b5ba84'::text,1793102745300::bigint),
 ('c9d45e4153cabb56eb783ed005fc1749002ba7ffb7df61e4cb76d7c941c78c93'::text,1793105735029::bigint),
 ('d25a1cdcb76eb8267fa79368d746ee5c7c6dca0884e0146a07e1097d57db7b46'::text,1793117791412::bigint),
 ('2defdee6d797ffebf1280617c8d391e674d15f795d35fc54dba505c467e8f501'::text,1793120529791::bigint),
 ('9f15dad255bd3bcc231828022bbc8088f9b1619fcd9561270ec55d06fa132d43'::text,1793120551259::bigint),
 ('e55ac817947698800c3feac3191f46214a508690210b7d7ce0e14efffe054135'::text,1796140458757::bigint),
 ('9f9a189c6d77819c2cfb9d486385c0f3d708a1d7d17e7c94bc610caa8f3a0bd6'::text,1796140481745::bigint),
 ('a9b35deb1bf232646296c75ca1d86743456f4a87b6a1ae5ed1598ac7427fc05a'::text,1796142471021::bigint),
 ('e793f2c8109e34470eb47d0b99d19abc780b76a3c62063c77887cdac7ce721d0'::text,1796142607880::bigint),
 ('2201e26c15822264756c5424cae6e15bb08cbce2724501c9ca9436eb4e78e028'::text,1796142698958::bigint),
 ('7cff4c02238ed8e4a360caca6074e425a9da43cc8a486692749e961cc90f226a'::text,1796148356581::bigint),
 ('57846a6c840dc22221d48a7af23a27462d9b7535a34f9f1999647c19ebf57788'::text,1796148736977::bigint),
 ('4d683744d9d81fbe772fd791ecf05a57932cee8326ec637e520403986bd739c1'::text,1796148851294::bigint),
 ('1d00ff7b89b61c55fe7deb8524b6a933e5122dfc4f3d16f7f64feb30c5541c8d'::text,1796342400023::bigint),
 ('5eebb310c1021167612bd383c17543f856c62900e3178eba73ab99485ccd9e00'::text,1796342400024::bigint),
 ('67bdaf51cbda24cf1053eb7027aaa8f335c7e8010a4ab6e6e563e8612ccb6b01'::text,1796342400025::bigint),
 ('2bee89db16b12a99a9c08a94da46649e964a10c71bdd6b94251d428a55258371'::text,1796342400026::bigint),
 ('aa4d6d14e5358286cef5e204bdb88a4f70051ad876fb911380e3a6ce6951f08e'::text,1796342400027::bigint),
 ('38e0930ee270e2133cc403681c4f2766038774a856d3d8cfbd4fa6f38c44fa76'::text,1796342400028::bigint),
 ('a9272e47a52a9c9893e6471f59d005812057c373bae04c0e7283e029267e2eab'::text,1796342400029::bigint),
 ('e86701d3d39c34f8ddb41eeac14c8f663a9fabbda14e4801eb6caaf2b30482b3'::text,1796342400030::bigint),
 ('2559e2a7157a5c217a3bcc1c1c9e728e4f321cd8667ee596703f85a2ee2b7133'::text,1796342400031::bigint),
 ('25e1053b070e2d387e88f299dbe6ef1ac755fc0451ab6427a400ca1b918f7e69'::text,1796342400032::bigint),
 ('b733eb859abe47f43d925e3750ccc424b9c34fd0ee0830f0460f80a28653e96e'::text,1796342400033::bigint),
 ('5591c28c2b892ac3e58abac2b86230cc0d0d61002424dbd15de4445ab171c134'::text,1796342400034::bigint),
 ('20a2607f676644fc1a4a9109d6c34cad2845dd11383ec3b89d1e31ef682664c5'::text,1796342400035::bigint),
 ('b5c80e45a47544e4112033eff572dcde8c059e9e2cb1482bc5288122be7130ec'::text,1796342400036::bigint),
 ('0d576a5cd93b8cdb104adeab97d1b5ea29a7fd3045e7b448bce208464bd08fd6'::text,1796342400037::bigint),
 ('d896d16294e1a58d93ad4ef02b313bc65a6fd6a79b609b84ecd92aaea97c2b99'::text,1796342400038::bigint),
 ('d11a02feee4edf1c685121544d4b2f038d3ffed0121704a48c4e3daef2c79d0e'::text,1796342400039::bigint),
 ('983be18c90449d041577a717f56e9d06197830ce7c6ac1d77bf99096c9f197e6'::text,1796342400040::bigint),
 ('fee4c6b050b0033f7fbc28dc3cc0574b5e6243856c48cd6835712fb7da01d832'::text,1796342400041::bigint),
 ('a69e7e5b92d0557c4f7bdeb3323efaeb73597134fdb73f941e691ba3eed6aaef'::text,1796342400042::bigint),
 ('5937442e61aa082293c170c51f034ff3fdbef659d6fed946c124e930fd6b3eac'::text,1796342400043::bigint),
 ('b2b722bc45a0b44b1e62938f31cb57a0d994ad5d20269cd8f8fac2367dc2e703'::text,1796342400044::bigint),
 ('1a227bb99e64c04785da5d0c183895dcc700ad6237e9767aca8924e264474db1'::text,1796342400045::bigint),
 ('b37e9ef3588b3f4c011e4f6efca4590f2b1973329b2133957633dd0f0a22e483'::text,1796342400046::bigint),
 ('6864e8d5de8a431ac9d1de2bf79b873430d84530a27a3521b868a56bcdcdb1b6'::text,1796342400047::bigint),
 ('d7ccbbc24e416b5c2b88cd5021ec9b4c1ab9d34ebfaa71f3035048739564a980'::text,1796342400048::bigint),
 ('1a9a93de356b2e85a368ef0467ba3dbc06a1ae2cdcd67a65a3fefa1e19cf901b'::text,1796342400049::bigint),
 ('4932eb1dc365528882c657426cafab69b4882aef21154ebc0966105135eb960d'::text,1796342400050::bigint),
 ('f944ff9ee6fda46625496c3cda7789a75edc66eb4ac5e506fcdb781b94838cd1'::text,1796342400051::bigint),
 ('b765e03c4b9a1d09aac43587217b8ae73d9460fbac45a329a2323ccf0fad7d12'::text,1796342400052::bigint)
 ) AS expected(hash,stamp))) THEN RAISE EXCEPTION 'DPG preflight history mismatch'; END IF;
END;
$release_guard$;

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


-- Exercise real permission boundaries with disposable connection records.
-- The savepoint is rolled back even when the outer release is committed.
SAVEPOINT cloud_owner_acceptance;
SET LOCAL ROLE service_role;
DO $acceptance$
DECLARE
 o uuid := '5337310d-e542-4646-af0e-8cae90be0958';
 c uuid := gen_random_uuid();
 k uuid := gen_random_uuid();
 replacement uuid := gen_random_uuid();
 execution uuid := gen_random_uuid();
 expiry timestamptz := clock_timestamp()+interval '1 hour';
 args jsonb;
 v jsonb;
BEGIN
 IF public.dpg_owner_agent_bridge(o,'health','{}') IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'Owner health failed';
 END IF;
 IF public.dpg_owner_agent_bridge(gen_random_uuid(),'owner','{}') IS DISTINCT FROM 'false'::jsonb
    OR public.dpg_owner_agent_bridge(o,'session',jsonb_build_object('sessionId',gen_random_uuid())) IS DISTINCT FROM 'false'::jsonb THEN
   RAISE EXCEPTION 'Unknown identity/session was accepted';
 END IF;
 args := jsonb_build_object('connectionId',c,'credentialId',k,'digest',repeat('a',64),
   'expiresAt',expiry,'provider','other','label','Synthetic HTTPS bridge acceptance','scopes',jsonb_build_array('crm.read'));
 IF public.dpg_owner_agent_bridge(o,'create',args) IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'Atomic create failed';
 END IF;
 v := public.dpg_owner_agent_bridge(o,'credential',jsonb_build_object('id',k));
 IF v->'connection'->>'id' IS DISTINCT FROM c::text OR v->'credential'->>'digest' IS DISTINCT FROM repeat('a',64) THEN
   RAISE EXCEPTION 'Credential lookup failed';
 END IF;
 IF public.dpg_owner_agent_bridge(o,'delegation_save',jsonb_build_object('connectionId',c,'revision',1,
     'sessionId',gen_random_uuid(),'expiresAt',clock_timestamp()+interval '5 minutes','ciphertext',repeat('a',64))) IS DISTINCT FROM 'false'::jsonb THEN
   RAISE EXCEPTION 'Unverified delegation accepted';
 END IF;
 IF public.dpg_owner_agent_bridge(o,'budget',jsonb_build_object('connectionId',c)) IS DISTINCT FROM 'true'::jsonb
    OR public.dpg_owner_agent_bridge(o,'contact',jsonb_build_object('connectionId',c,'revision',1)) IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'Budget/contact failed';
 END IF;
 IF public.dpg_owner_agent_bridge(o,'audit',jsonb_build_object('connectionId',c,'executionId',execution,'operation','sales_pipeline','phase','started')) IS DISTINCT FROM 'true'::jsonb
    OR public.dpg_owner_agent_bridge(o,'audit',jsonb_build_object('connectionId',c,'executionId',execution,'operation','sales_pipeline','phase','completed')) IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'Audit failed';
 END IF;
 v:=public.dpg_owner_agent_bridge(o,'snapshot','{}');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v->'connections') AS elem(value) WHERE elem.value->>'id'=c::text)
    OR v::text LIKE '%'||repeat('a',64)||'%' THEN
   RAISE EXCEPTION 'Snapshot isolation failed';
 END IF;
 IF public.dpg_owner_agent_bridge(o,'rotate',jsonb_build_object('connectionId',c,'revision',1,'credentialId',replacement,'digest',repeat('b',64),'expiresAt',expiry)) IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'Atomic rotate failed';
 END IF;
 v:=public.dpg_owner_agent_bridge(o,'credential',jsonb_build_object('id',k));
 IF v->'credential'->>'revokedAt' IS NULL THEN RAISE EXCEPTION 'Old credential was not revoked'; END IF;
 IF public.dpg_owner_agent_bridge(o,'revoke',jsonb_build_object('connectionId',c,'revision',1)) IS DISTINCT FROM 'false'::jsonb
    OR public.dpg_owner_agent_bridge(o,'revoke',jsonb_build_object('connectionId',c,'revision',2)) IS DISTINCT FROM 'true'::jsonb THEN
   RAISE EXCEPTION 'Compare-and-set revocation failed';
 END IF;
 v:=public.dpg_owner_agent_bridge(o,'credential',jsonb_build_object('id',replacement));
 IF v->'connection'->>'status' IS DISTINCT FROM 'revoked' OR v->'credential'->>'revokedAt' IS NULL THEN
   RAISE EXCEPTION 'Revocation did not invalidate replacement';
 END IF;
 BEGIN
   PERFORM public.dpg_owner_agent_bridge(o,'arbitrary_sql','{}');
   RAISE EXCEPTION 'Unexpected operation accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
END;
$acceptance$;
RESET ROLE;
ROLLBACK TO SAVEPOINT cloud_owner_acceptance;
RELEASE SAVEPOINT cloud_owner_acceptance;

INSERT INTO drizzle.__drizzle_migrations (hash,created_at) VALUES ('dc90c0ad2942f9ad80ec356530cf3a477ec6ad8c483310bc4d34ee2418cf20a1',1796342400053);
DO $release_guard$
BEGIN
 IF (SELECT count(*) FROM drizzle.__drizzle_migrations)<>66 OR EXISTS ((SELECT hash::text,created_at::bigint FROM drizzle.__drizzle_migrations) EXCEPT ALL (SELECT * FROM (VALUES
 ('b2ef0326c0e718df15f5bac13ddd3a51bd87967f7790e42c9323c5f2453574c5'::text,1789804139926::bigint),
 ('dbd65cfa38ef87d7ec62106346a88e94dfc5e5452e8b45712c1cd27129ba6dc9'::text,1789804209348::bigint),
 ('7e854750da242dc912b8888147cbf6f1ea44dffbf9eca33f4bcf226bf8b993a6'::text,1789804339502::bigint),
 ('4fa962fe07aecae6d3a65ed11741e66d6c0480f89c4cc7a78bc44070bf47c803'::text,1789860000000::bigint),
 ('07a4ad3ee87e108f536249d373a25c51a559a12c42df5cfba8ea8720d7aada67'::text,1789895117341::bigint),
 ('3a7d02762cb4a82a1d13ddaed5d4dbf23f058ec613052ccf43bde58d803c2c33'::text,1789946958314::bigint),
 ('04220e3bf58738ce0651f42322d1574a1f8b3c4f7be364b1105f668c9ef5ec4b'::text,1789990404447::bigint),
 ('51d8773901b18b407c77d2b68a3c91763df484f6a92f140cc1e0fcd02cb3c04e'::text,1790011868438::bigint),
 ('ae2c0473684a0fce6b2daa5f01d720f9d328f359ec7eb4e030e92e40a20fd664'::text,1790132493650::bigint),
 ('78d77df1e8007555ed04149e6356ff7ce07d733417b2a663b6f8f177f8c78961'::text,1791742736929::bigint),
 ('e17054a4235f805d38f7709d0ede7486b73e3b14c9400caf00348f46ea4dbeff'::text,1791747180085::bigint),
 ('1d00fe958af706f57364565b3bfe7ed61acfa54be887f00f50a2c9355230d10d'::text,1791752960572::bigint),
 ('21c92af5d986e3e957646b371ac41121594f4e481f1d4ea0e27c3ff7e7f3ed7f'::text,1791755922332::bigint),
 ('680a99e1509e24274d2bd232d497005dc15e204ef6e094f70ed11e016573c1ae'::text,1791756522348::bigint),
 ('0e3542fa0565853d1bb714943b6ba094a331cd4573a485a42cacf2302db1b941'::text,1791756538447::bigint),
 ('b5076c7d2bda654ddec8ccbf0b2376a654ae6e7f0b00d0657d6beb268dbad7dd'::text,1793086617944::bigint),
 ('3cad3721992887ea7224b7b7cbbab72b5c33ab679ed3d2f9708e1142893472a3'::text,1793087493644::bigint),
 ('2d972de0fee1b3a50f384b7f58f6c2e635b467081e312c6a4a61cf7f8ccf1448'::text,1793090831957::bigint),
 ('a62b12397d7c943487776b4d9d793714303b9804043730a557138ceea909834b'::text,1793094442348::bigint),
 ('214169988be340942bc9b424bf298b243bd3c56f64da9a3904ba5cd5440c6b15'::text,1793099239680::bigint),
 ('1c5b46b31b42a2950b15c05f3081644279ef3f23fcdad0bfd23e3c20f816d2b0'::text,1793100655673::bigint),
 ('6c64b40f542ec1d545acd45d42bb02ad5cc09bf618affa36706658ed0d5f917f'::text,1793102134118::bigint),
 ('67842ed0dd472ff3ada90e7716686508714f06f0c6c19e08a4a40f7467b5ba84'::text,1793102745300::bigint),
 ('c9d45e4153cabb56eb783ed005fc1749002ba7ffb7df61e4cb76d7c941c78c93'::text,1793105735029::bigint),
 ('d25a1cdcb76eb8267fa79368d746ee5c7c6dca0884e0146a07e1097d57db7b46'::text,1793117791412::bigint),
 ('2defdee6d797ffebf1280617c8d391e674d15f795d35fc54dba505c467e8f501'::text,1793120529791::bigint),
 ('9f15dad255bd3bcc231828022bbc8088f9b1619fcd9561270ec55d06fa132d43'::text,1793120551259::bigint),
 ('e55ac817947698800c3feac3191f46214a508690210b7d7ce0e14efffe054135'::text,1796140458757::bigint),
 ('9f9a189c6d77819c2cfb9d486385c0f3d708a1d7d17e7c94bc610caa8f3a0bd6'::text,1796140481745::bigint),
 ('a9b35deb1bf232646296c75ca1d86743456f4a87b6a1ae5ed1598ac7427fc05a'::text,1796142471021::bigint),
 ('e793f2c8109e34470eb47d0b99d19abc780b76a3c62063c77887cdac7ce721d0'::text,1796142607880::bigint),
 ('2201e26c15822264756c5424cae6e15bb08cbce2724501c9ca9436eb4e78e028'::text,1796142698958::bigint),
 ('7cff4c02238ed8e4a360caca6074e425a9da43cc8a486692749e961cc90f226a'::text,1796148356581::bigint),
 ('57846a6c840dc22221d48a7af23a27462d9b7535a34f9f1999647c19ebf57788'::text,1796148736977::bigint),
 ('4d683744d9d81fbe772fd791ecf05a57932cee8326ec637e520403986bd739c1'::text,1796148851294::bigint),
 ('1d00ff7b89b61c55fe7deb8524b6a933e5122dfc4f3d16f7f64feb30c5541c8d'::text,1796342400023::bigint),
 ('5eebb310c1021167612bd383c17543f856c62900e3178eba73ab99485ccd9e00'::text,1796342400024::bigint),
 ('67bdaf51cbda24cf1053eb7027aaa8f335c7e8010a4ab6e6e563e8612ccb6b01'::text,1796342400025::bigint),
 ('2bee89db16b12a99a9c08a94da46649e964a10c71bdd6b94251d428a55258371'::text,1796342400026::bigint),
 ('aa4d6d14e5358286cef5e204bdb88a4f70051ad876fb911380e3a6ce6951f08e'::text,1796342400027::bigint),
 ('38e0930ee270e2133cc403681c4f2766038774a856d3d8cfbd4fa6f38c44fa76'::text,1796342400028::bigint),
 ('a9272e47a52a9c9893e6471f59d005812057c373bae04c0e7283e029267e2eab'::text,1796342400029::bigint),
 ('e86701d3d39c34f8ddb41eeac14c8f663a9fabbda14e4801eb6caaf2b30482b3'::text,1796342400030::bigint),
 ('2559e2a7157a5c217a3bcc1c1c9e728e4f321cd8667ee596703f85a2ee2b7133'::text,1796342400031::bigint),
 ('25e1053b070e2d387e88f299dbe6ef1ac755fc0451ab6427a400ca1b918f7e69'::text,1796342400032::bigint),
 ('b733eb859abe47f43d925e3750ccc424b9c34fd0ee0830f0460f80a28653e96e'::text,1796342400033::bigint),
 ('5591c28c2b892ac3e58abac2b86230cc0d0d61002424dbd15de4445ab171c134'::text,1796342400034::bigint),
 ('20a2607f676644fc1a4a9109d6c34cad2845dd11383ec3b89d1e31ef682664c5'::text,1796342400035::bigint),
 ('b5c80e45a47544e4112033eff572dcde8c059e9e2cb1482bc5288122be7130ec'::text,1796342400036::bigint),
 ('0d576a5cd93b8cdb104adeab97d1b5ea29a7fd3045e7b448bce208464bd08fd6'::text,1796342400037::bigint),
 ('d896d16294e1a58d93ad4ef02b313bc65a6fd6a79b609b84ecd92aaea97c2b99'::text,1796342400038::bigint),
 ('d11a02feee4edf1c685121544d4b2f038d3ffed0121704a48c4e3daef2c79d0e'::text,1796342400039::bigint),
 ('983be18c90449d041577a717f56e9d06197830ce7c6ac1d77bf99096c9f197e6'::text,1796342400040::bigint),
 ('fee4c6b050b0033f7fbc28dc3cc0574b5e6243856c48cd6835712fb7da01d832'::text,1796342400041::bigint),
 ('a69e7e5b92d0557c4f7bdeb3323efaeb73597134fdb73f941e691ba3eed6aaef'::text,1796342400042::bigint),
 ('5937442e61aa082293c170c51f034ff3fdbef659d6fed946c124e930fd6b3eac'::text,1796342400043::bigint),
 ('b2b722bc45a0b44b1e62938f31cb57a0d994ad5d20269cd8f8fac2367dc2e703'::text,1796342400044::bigint),
 ('1a227bb99e64c04785da5d0c183895dcc700ad6237e9767aca8924e264474db1'::text,1796342400045::bigint),
 ('b37e9ef3588b3f4c011e4f6efca4590f2b1973329b2133957633dd0f0a22e483'::text,1796342400046::bigint),
 ('6864e8d5de8a431ac9d1de2bf79b873430d84530a27a3521b868a56bcdcdb1b6'::text,1796342400047::bigint),
 ('d7ccbbc24e416b5c2b88cd5021ec9b4c1ab9d34ebfaa71f3035048739564a980'::text,1796342400048::bigint),
 ('1a9a93de356b2e85a368ef0467ba3dbc06a1ae2cdcd67a65a3fefa1e19cf901b'::text,1796342400049::bigint),
 ('4932eb1dc365528882c657426cafab69b4882aef21154ebc0966105135eb960d'::text,1796342400050::bigint),
 ('f944ff9ee6fda46625496c3cda7789a75edc66eb4ac5e506fcdb781b94838cd1'::text,1796342400051::bigint),
 ('b765e03c4b9a1d09aac43587217b8ae73d9460fbac45a329a2323ccf0fad7d12'::text,1796342400052::bigint),
 ('dc90c0ad2942f9ad80ec356530cf3a477ec6ad8c483310bc4d34ee2418cf20a1'::text,1796342400053::bigint)
 ) AS expected(hash,stamp))) THEN RAISE EXCEPTION 'DPG postflight history mismatch'; END IF;
END;
$release_guard$;

SELECT count(*) AS verified_migration_rows_inside_transaction,max(created_at) AS last_migration_timestamp,true AS cloud_owner_bridge_acceptance_passed FROM drizzle.__drizzle_migrations;
ROLLBACK;
