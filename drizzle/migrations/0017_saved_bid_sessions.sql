CREATE TABLE public.bid_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 estimate_version_id uuid NOT NULL REFERENCES public.estimate_versions(id),
 assistant_conversation_id uuid NOT NULL UNIQUE REFERENCES public.assistant_conversations(id) ON DELETE CASCADE,
 opportunity_id uuid REFERENCES public.opportunities(id),
 project_id uuid REFERENCES public.projects(id),
 status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','PAUSED','CLOSED')),
 created_by uuid NOT NULL REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (estimate_version_id, created_by)
);
GRANT SELECT, INSERT ON public.bid_sessions TO authenticated;
GRANT UPDATE (status) ON public.bid_sessions TO authenticated;
GRANT ALL ON public.bid_sessions TO service_role;
ALTER TABLE public.bid_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "bid sessions team metadata read" ON public.bid_sessions FOR SELECT TO authenticated USING (true);
CREATE POLICY "bid sessions authorized own insert" ON public.bid_sessions FOR INSERT TO authenticated WITH CHECK (
 created_by = auth.uid() AND public.can_write('estimating')
 AND EXISTS (SELECT 1 FROM public.assistant_conversations c WHERE c.id = assistant_conversation_id AND c.owner_id = auth.uid() AND c.context_type = 'estimate_version' AND c.context_id = estimate_version_id)
 AND EXISTS (SELECT 1 FROM public.estimate_versions v WHERE v.id = estimate_version_id AND v.status IN ('DRAFT','IN_REVIEW'))
);
CREATE POLICY "bid sessions authorized own status" ON public.bid_sessions FOR UPDATE TO authenticated USING (created_by = auth.uid() AND public.can_write('estimating')) WITH CHECK (created_by = auth.uid() AND public.can_write('estimating'));
CREATE INDEX bid_sessions_opportunity ON public.bid_sessions(opportunity_id);
CREATE INDEX bid_sessions_project ON public.bid_sessions(project_id);
CREATE TRIGGER bid_sessions_updated BEFORE UPDATE ON public.bid_sessions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
COMMENT ON TABLE public.bid_sessions IS 'Links saved per-person AI conversations to an existing estimate version. Team-readable metadata does not grant transcript access or financial approval.';

CREATE FUNCTION public.start_bid_session(_version_id uuid DEFAULT NULL, _opportunity_id uuid DEFAULT NULL, _project_id uuid DEFAULT NULL, _name text DEFAULT NULL)
RETURNS TABLE (session_id uuid, conversation_id uuid, estimate_id uuid, version_id uuid)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
 v public.estimate_versions%ROWTYPE;
 e public.estimates%ROWTYPE;
 p public.projects%ROWTYPE;
 o public.opportunities%ROWTYPE;
 s public.bid_sessions%ROWTYPE;
 c_id uuid;
 opp_id uuid := _opportunity_id;
 bid_name text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_write('estimating') THEN RAISE EXCEPTION 'You do not have permission to start a bid.'; END IF;
 IF _version_id IS NOT NULL AND (_opportunity_id IS NOT NULL OR _project_id IS NOT NULL) THEN RAISE EXCEPTION 'Choose one bid starting point.'; END IF;
 IF _opportunity_id IS NOT NULL AND _project_id IS NOT NULL THEN RAISE EXCEPTION 'Choose one bid starting point.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(coalesce(_version_id::text,_project_id::text,_opportunity_id::text,auth.uid()::text),0));
 IF _project_id IS NOT NULL THEN
  SELECT * INTO p FROM public.projects WHERE id = _project_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not available.'; END IF;
  opp_id := p.opportunity_id;
 END IF;
 IF opp_id IS NOT NULL THEN
  SELECT * INTO o FROM public.opportunities WHERE id = opp_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Opportunity not available.'; END IF;
 END IF;
 IF _version_id IS NOT NULL THEN
  SELECT * INTO v FROM public.estimate_versions WHERE id = _version_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Estimate version not available.'; END IF;
  SELECT * INTO e FROM public.estimates WHERE id = v.estimate_id;
 ELSE
  IF opp_id IS NOT NULL OR _project_id IS NOT NULL THEN
   SELECT ev.* INTO v FROM public.estimate_versions ev JOIN public.estimates est ON est.id = ev.estimate_id
    WHERE NOT est.is_archived AND ((opp_id IS NOT NULL AND est.opportunity_id = opp_id) OR EXISTS (SELECT 1 FROM public.bid_sessions bs WHERE bs.estimate_version_id = ev.id AND bs.project_id = _project_id))
    ORDER BY (ev.status IN ('DRAFT','IN_REVIEW')) DESC, ev.created_at DESC LIMIT 1 FOR UPDATE OF ev;
   IF FOUND THEN SELECT * INTO e FROM public.estimates WHERE id = v.estimate_id; END IF;
  END IF;
  IF v.id IS NULL THEN
   bid_name := coalesce(nullif(btrim(_name),''),p.name,o.name);
   IF bid_name IS NULL THEN RAISE EXCEPTION 'Enter a bid name.'; END IF;
   INSERT INTO public.estimates (estimate_code,name,opportunity_id,contact_id,company_id,property_id,created_by)
    VALUES ('DPG-AI-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),left(bid_name,180),opp_id,coalesce(p.contact_id,o.contact_id),coalesce(p.company_id,o.company_id),p.property_id,auth.uid()) RETURNING * INTO e;
   INSERT INTO public.estimate_versions (estimate_id,version_number,status,created_by) VALUES (e.id,1,'DRAFT',auth.uid()) RETURNING * INTO v;
  END IF;
 END IF;
 SELECT * INTO s FROM public.bid_sessions WHERE estimate_version_id = v.id AND created_by = auth.uid();
 IF FOUND THEN
  RETURN QUERY SELECT s.id,s.assistant_conversation_id,e.id,v.id; RETURN;
 END IF;
 IF v.status NOT IN ('DRAFT','IN_REVIEW') THEN RAISE EXCEPTION 'This version is locked. Open the estimate and create a draft revision first.'; END IF;
 INSERT INTO public.assistant_conversations (owner_id,title,context_type,context_id)
  VALUES (auth.uid(),left('Bid: ' || e.name || ' · v' || v.version_number,120),'estimate_version',v.id) RETURNING id INTO c_id;
 INSERT INTO public.bid_sessions (estimate_version_id,assistant_conversation_id,opportunity_id,project_id,created_by)
  VALUES (v.id,c_id,e.opportunity_id,_project_id,auth.uid()) RETURNING * INTO s;
 RETURN QUERY SELECT s.id,c_id,e.id,v.id;
END;
$$;
REVOKE ALL ON FUNCTION public.start_bid_session(uuid,uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_bid_session(uuid,uuid,uuid,text) TO authenticated, service_role;