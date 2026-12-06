-- Candidate only. Owner-only rehearsal; no impersonated auth.uid() or public RPC bypass.
-- Mirrors the portal's clone_estimate_revision (0003), including its parent lock
-- and scope/line/factor remapping. Child triggers lock the source version on edits.
-- Serialize pricing-question changes on the same version row used for
-- revision snapshots. Preserve existing portal question permissions; do not
-- expand grants or edit historical migration 0021.
CREATE FUNCTION public.guard_estimate_question_revision_snapshot() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE target uuid;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.version_id IS DISTINCT FROM OLD.version_id)
 THEN RAISE EXCEPTION 'Question identity cannot move between estimate versions'; END IF;
 target:=CASE WHEN TG_OP='DELETE' THEN OLD.version_id ELSE NEW.version_id END;
 PERFORM v.id FROM public.estimate_versions v WHERE v.id=target FOR UPDATE;
 IF NOT FOUND THEN
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Question version unavailable';
 END IF;
 IF TG_OP<>'DELETE' THEN
  IF NEW.scope_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.estimate_scopes WHERE id=NEW.scope_id AND version_id=target)
  THEN RAISE EXCEPTION 'Question scope must belong to its version'; END IF;
  RETURN NEW;
 END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.guard_estimate_question_revision_snapshot() FROM PUBLIC,anon;
CREATE TRIGGER guard_estimate_question_revision_snapshot BEFORE INSERT OR UPDATE OR DELETE ON public.estimate_open_questions
FOR EACH ROW EXECUTE FUNCTION public.guard_estimate_question_revision_snapshot();

CREATE FUNCTION dpg_agent_private.estimate_revision_snapshot(p_source uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' SET row_security=on SET timezone='UTC' AS $$
DECLARE v public.estimate_versions%rowtype; e public.estimates%rowtype; snapshot jsonb; latest integer;
BEGIN
 SELECT v0.* INTO v FROM public.estimate_versions v0 JOIN public.estimates e0 ON e0.id=v0.estimate_id
 JOIN public.opportunities o ON o.id=e0.opportunity_id
 WHERE v0.id=p_source AND NOT e0.is_archived AND o.opportunity_code LIKE 'DEMO-O-%' AND o.stage::text NOT IN ('WON','LOST');
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO e FROM public.estimates WHERE id=v.estimate_id;
 SELECT max(version_number) INTO latest FROM public.estimate_versions WHERE estimate_id=e.id;
 -- No silently truncated source or branch from an obsolete version.
 IF v.version_number<>latest THEN RAISE EXCEPTION 'Choose the latest estimate version'; END IF;
 IF (SELECT count(*) FROM (SELECT id FROM public.estimate_scopes WHERE version_id=v.id LIMIT 101)s)>100 OR
    (SELECT count(*) FROM (SELECT l.id FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id=l.scope_id WHERE s.version_id=v.id LIMIT 1001)x)>1000 OR
    (SELECT count(*) FROM (SELECT id FROM public.estimate_factor_applications WHERE version_id=v.id LIMIT 1001)f)>1000 OR
    (SELECT count(*) FROM (SELECT id FROM public.estimate_open_questions WHERE version_id=v.id LIMIT 501)q)>500
 THEN RAISE EXCEPTION 'Estimate exceeds revision rehearsal limits'; END IF;
 SELECT jsonb_build_object(
 'estimate_id',e.id,'estimate_code',e.estimate_code,'estimate_name',e.name,'opportunity_id',e.opportunity_id,
 'version',to_jsonb(v),
 'scopes',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.sort_order,s.id) FROM public.estimate_scopes s WHERE s.version_id=v.id),'[]'::jsonb),
 'lines',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.sort_order,l.id) FROM public.estimate_cost_lines l JOIN public.estimate_scopes s ON s.id=l.scope_id WHERE s.version_id=v.id),'[]'::jsonb),
 'factors',coalesce((SELECT jsonb_agg(to_jsonb(f) ORDER BY f.sort_order,f.id) FROM public.estimate_factor_applications f WHERE f.version_id=v.id),'[]'::jsonb),
 'questions',coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM public.estimate_open_questions q WHERE q.version_id=v.id),'[]'::jsonb))
 INTO snapshot;
 IF octet_length(snapshot::text)>524288 THEN RAISE EXCEPTION 'Estimate snapshot exceeds rehearsal payload limit'; END IF;
 -- Optimistic concurrency fingerprint, not an authentication secret.
 RETURN snapshot||jsonb_build_object('source_fingerprint',md5(snapshot::text));
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.estimate_revision_snapshot(uuid) FROM PUBLIC,anon,authenticated,dpg_agent_metadata;

CREATE FUNCTION dpg_agent_private.read_estimate_revision_context(p_key uuid,p_digest text,p_source uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='UTC' AS $$
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.read','finance.read','materials.read','crm.read']) IS NULL THEN RETURN NULL; END IF;
 RETURN dpg_agent_private.estimate_revision_snapshot(p_source);
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_estimate_revision_context(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_estimate_revision_context(uuid,text,uuid) TO dpg_agent_metadata;

CREATE FUNCTION dpg_agent_private.create_estimate_revision(p_key uuid,p_digest text,p_execution uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='UTC' AS $$
DECLARE actor uuid; conn uuid; req text; reason text; source_id uuid; estimate_id_value uuid;
 source public.estimate_versions%rowtype; prior dpg_agent_private.rehearsal_command_receipts%rowtype;
 snapshot jsonb; item jsonb; scope_map jsonb:='{}'; line_map jsonb:='{}'; new_id uuid; vid uuid; next_number integer; result jsonb;
BEGIN
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.draft','estimating.read','finance.read','materials.read','crm.read']);
 IF actor IS NULL THEN RETURN NULL; END IF;
 SELECT connection_id INTO conn FROM dpg_agent_private.credentials WHERE id=p_key;
 IF NOT EXISTS(SELECT 1 FROM dpg_agent_private.execution_events WHERE execution_id=p_execution AND connection_id=conn AND employee_id=actor AND operation='create_estimate_revision' AND phase='started') THEN RAISE EXCEPTION 'Missing execution audit'; END IF;
 req:=p_input->>'request_id'; reason:=btrim(p_input->>'revision_reason'); source_id:=(p_input->>'source_version_id')::uuid;
 IF req IS NULL OR req !~ '^[a-zA-Z0-9_-]{8,100}$' OR coalesce(length(reason),0) NOT BETWEEN 1 AND 500 OR source_id IS NULL OR coalesce(p_input->>'source_fingerprint','') !~ '^[a-f0-9]{32}$' THEN RAISE EXCEPTION 'Invalid revision request'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(conn::text||':'||req,0));
 SELECT * INTO prior FROM dpg_agent_private.rehearsal_command_receipts WHERE connection_id=conn AND request_id=req;
 IF FOUND THEN
  IF prior.operation<>'create_estimate_revision' OR prior.input<>p_input THEN RAISE EXCEPTION 'Request identifier already used with different input'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 -- Same lock order as the human revision RPC. Child writes lock the version.
 SELECT e.id INTO estimate_id_value FROM public.estimates e JOIN public.estimate_versions v ON v.estimate_id=e.id
 JOIN public.opportunities o ON o.id=e.opportunity_id WHERE v.id=source_id AND NOT e.is_archived AND o.opportunity_code LIKE 'DEMO-O-%' AND o.stage::text NOT IN ('WON','LOST') FOR UPDATE OF e;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an open rehearsal estimate'; END IF;
 SELECT * INTO source FROM public.estimate_versions WHERE id=source_id AND estimate_id=estimate_id_value FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Source version unavailable'; END IF;
 snapshot:=dpg_agent_private.estimate_revision_snapshot(source_id);
 IF snapshot IS NULL OR snapshot->>'source_fingerprint' IS DISTINCT FROM p_input->>'source_fingerprint' THEN RAISE EXCEPTION 'Source estimate changed; review again'; END IF;
 next_number:=source.version_number+1; vid:=md5('dpg-revision:'||conn::text||':'||req)::uuid;
 -- Preserve the source, including all historical pricing evidence. Reset approval
 -- and document presentation metadata on the new draft, never mark it approved.
 INSERT INTO public.estimate_versions SELECT (jsonb_populate_record(NULL::public.estimate_versions,
  to_jsonb(source)||jsonb_build_object('id',vid,'version_number',next_number,'status','DRAFT',
  'source_version_id',source.id,'revision_reason',reason,'created_by',actor,'created_at',now(),'updated_at',now(),
  'locked_at',NULL,'approved_at',NULL,'approved_by',NULL,'accepted_at',NULL,'sent_at',NULL,'proposal_branding',NULL))).*;
 FOR item IN SELECT value FROM jsonb_array_elements(snapshot->'scopes') LOOP
  new_id:=md5(vid::text||':scope:'||(item->>'id'))::uuid;
  scope_map:=scope_map||jsonb_build_object(item->>'id',new_id);
  INSERT INTO public.estimate_scopes SELECT (jsonb_populate_record(NULL::public.estimate_scopes,
   item||jsonb_build_object('id',new_id,'version_id',vid,'created_at',now(),'updated_at',now()))).*;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(snapshot->'lines') LOOP
  new_id:=md5(vid::text||':line:'||(item->>'id'))::uuid;
  line_map:=line_map||jsonb_build_object(item->>'id',new_id);
  INSERT INTO public.estimate_cost_lines SELECT (jsonb_populate_record(NULL::public.estimate_cost_lines,
   item||jsonb_build_object('id',new_id,'scope_id',scope_map->>(item->>'scope_id'),'created_at',now(),'updated_at',now()))).*;
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(snapshot->'factors') LOOP
  INSERT INTO public.estimate_factor_applications SELECT (jsonb_populate_record(NULL::public.estimate_factor_applications,
   item||jsonb_build_object('id',md5(vid::text||':factor:'||(item->>'id'))::uuid,'version_id',vid,
   'scope_id',scope_map->>(item->>'scope_id'),'cost_line_id',line_map->>(item->>'cost_line_id'),'created_at',now()))).*;
 END LOOP;
 -- Carry every unresolved question, including version-wide questions.
 -- Resolved/dismissed questions remain on the immutable source history.
 FOR item IN SELECT value FROM jsonb_array_elements(snapshot->'questions') WHERE value->>'status'='OPEN' LOOP
  IF item->>'scope_id' IS NOT NULL AND NOT (scope_map ? (item->>'scope_id')) THEN RAISE EXCEPTION 'Question scope outside source revision'; END IF;
  INSERT INTO public.estimate_open_questions(id,version_id,scope_id,question,answer,status,blocks_pricing,source,created_by,answered_by,answered_at,created_at,updated_at)
  VALUES(md5(vid::text||':question:'||(item->>'id'))::uuid,vid,(scope_map->>(item->>'scope_id'))::uuid,item->>'question',item->>'answer','OPEN',(item->>'blocks_pricing')::boolean,item->>'source',(item->>'created_by')::uuid,NULL,NULL,now(),now());
 END LOOP;
 INSERT INTO public.audit_events(actor_id,action,record_type,record_id,record_label,previous_value,new_value)
 VALUES(actor,'ESTIMATE_REVISION_CREATED','estimate_version',vid,'Version '||next_number,source.id::text,vid::text);
 result:=jsonb_build_object('estimate_id',estimate_id_value,'version_id',vid,'source_version_id',source.id,'version_number',next_number,
  'status','DRAFT','pricing_status','COPIED_NOT_REVALIDATED','scope_count',jsonb_array_length(snapshot->'scopes'),
  'line_count',jsonb_array_length(snapshot->'lines'),'factor_count',jsonb_array_length(snapshot->'factors'),
  'open_question_count',(SELECT count(*) FROM jsonb_array_elements(snapshot->'questions') q WHERE q->>'status'='OPEN'),
  'approved',false,'sent',false,'original_execution_id',p_execution,'portal_path','/os/estimating/'||estimate_id_value::text,
  'note','Source pricing and snapshots copied unchanged, not refreshed. Unresolved pricing questions carried forward. Review new scope, current rates and totals before approval. No original version or proposal was modified.');
 INSERT INTO dpg_agent_private.rehearsal_command_receipts(connection_id,request_id,execution_id,employee_id,operation,input,result)
 VALUES(conn,req,p_execution,actor,'create_estimate_revision',p_input,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.create_estimate_revision(uuid,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.create_estimate_revision(uuid,text,uuid,jsonb) TO dpg_agent_metadata;
