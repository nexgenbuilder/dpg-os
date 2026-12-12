-- Candidate. Only existing reviewed posted receipts; never read personal drafts or private storage.
CREATE FUNCTION dpg_agent_private.read_posted_receipt_source(p_key uuid,p_digest text,p_expense uuid,p_projects uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE target jsonb; evidence jsonb; latest jsonb; published jsonb; projects jsonb; enabled boolean; payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['finance.read','projects.read']) IS NULL THEN RETURN NULL; END IF;
 IF p_expense IS NULL OR cardinality(p_projects) IS NULL OR cardinality(p_projects)>200 THEN RAISE EXCEPTION 'Invalid receipt selection'; END IF;
 SELECT jsonb_build_object('id',e.id,'project_id',e.project_id,'amount',e.amount,'vendor',e.vendor,'category',e.category,'expense_date',e.expense_date,'approval_status',e.approval_status),r.reviewed
 INTO target,evidence FROM public.expenses e JOIN public.expense_receipts r ON r.expense_id=e.id WHERE e.id=p_expense;
 IF target IS NULL THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('revision',p.revision,'assignments',p.assignments,'expected_project_id',p.expected_project_id)
 INTO latest FROM public.expense_receipt_allocation_plans p WHERE p.expense_id=p_expense ORDER BY p.revision DESC LIMIT 1;
 SELECT jsonb_build_object('revision',a.revision,'assignments',p.assignments,'project_totals',a.project_totals)
 INTO published FROM public.expense_allocation_publications a JOIN public.expense_receipt_allocation_plans p ON p.id=a.plan_id AND p.expense_id=a.expense_id AND p.revision=a.revision
 WHERE a.expense_id=p_expense ORDER BY a.revision DESC LIMIT 1;
 IF EXISTS(SELECT 1 FROM public.expense_allocation_publications WHERE expense_id=p_expense) AND (published IS NULL OR (published->>'revision')::integer<>(SELECT max(revision) FROM public.expense_allocation_publications WHERE expense_id=p_expense)) THEN RAISE EXCEPTION 'Publication evidence unavailable'; END IF;
 SELECT coalesce(jsonb_agg(p.id ORDER BY p.id),'[]'::jsonb) INTO projects FROM public.projects p WHERE p.id=ANY(p_projects);
 SELECT r.enabled INTO enabled FROM public.receipt_allocation_release r WHERE singleton;
 IF enabled IS NULL THEN RAISE EXCEPTION 'Receipt allocation release state unavailable'; END IF;
 payload:=jsonb_build_object('expense',target,'reviewed',evidence,'latest_plan',latest,'publication',published,'available_project_ids',projects,'publication_enabled',enabled,'generated_at',statement_timestamp());
 IF octet_length(payload::text)>1000000 THEN RAISE EXCEPTION 'Receipt snapshot too large'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_posted_receipt_source(uuid,text,uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_posted_receipt_source(uuid,text,uuid,uuid[]) TO dpg_agent_metadata;
