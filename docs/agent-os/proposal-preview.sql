-- Candidate owner-only read. Returns inputs to the trusted proposal engine;
-- the external tool returns a whitelisted draft presentation, not this raw row set.
CREATE FUNCTION dpg_agent_private.read_proposal_preview_source(p_key uuid,p_digest text,p_version uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on SET timezone='UTC' AS $$
DECLARE snapshot jsonb; header jsonb; brand jsonb; questions integer; customer_linked boolean; property_linked boolean;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['estimating.read','finance.read','materials.read','crm.read']) IS NULL THEN RETURN NULL; END IF;
 snapshot:=dpg_agent_private.estimate_revision_snapshot(p_version);
 IF snapshot IS NULL THEN RETURN NULL; END IF;
 SELECT jsonb_build_object('estimate_code',e.estimate_code,'name',e.name,
 'contact',CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('first_name',c.first_name,'last_name',c.last_name) ELSE NULL END,
 'company',CASE WHEN co.id IS NOT NULL THEN jsonb_build_object('name',co.name) ELSE NULL END,
 'property',CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('address',p.address,'city',p.city,'state',p.state,'postal_code',p.postal_code) ELSE NULL END),
 (coalesce(length(btrim(co.name)),0)>0 OR coalesce(length(btrim(concat_ws(' ',c.first_name,c.last_name))),0)>0),
 (p.id IS NOT NULL AND coalesce(length(btrim(p.address)),0)>0)
 INTO header,customer_linked,property_linked
 FROM public.estimates e LEFT JOIN public.contacts c ON c.id=e.contact_id
 LEFT JOIN public.companies co ON co.id=e.company_id LEFT JOIN public.properties p ON p.id=e.property_id
 WHERE e.id=(snapshot->>'estimate_id')::uuid;
 SELECT setting_value INTO brand FROM public.company_settings WHERE setting_key='document_branding';
 SELECT count(*)::integer INTO questions FROM public.estimate_open_questions WHERE version_id=p_version AND status='OPEN' AND blocks_pricing;
 IF header IS NULL THEN RETURN NULL; END IF;
 RETURN snapshot||jsonb_build_object('estimate',header,'branding',coalesce(brand,'{}'::jsonb),'blocking_questions',questions,
 'customer_linked',customer_linked,'property_linked',property_linked,'as_of',statement_timestamp());
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_proposal_preview_source(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_proposal_preview_source(uuid,text,uuid) TO dpg_agent_metadata;
