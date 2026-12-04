-- Integration candidate only. Register after migrations 0026–0029.
-- Keep recipient snapshots restricted to the author and owner. Shared
-- communications still expose their existing subject/body under existing RLS.
CREATE TABLE public.communication_draft_reviews (
 communication_id uuid PRIMARY KEY REFERENCES public.communications(id) ON DELETE RESTRICT,
 author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 recipient_to text NOT NULL CHECK(length(recipient_to) BETWEEN 3 AND 254 AND recipient_to ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$'),
 recipient_cc text CHECK(recipient_cc IS NULL OR (length(recipient_cc) BETWEEN 3 AND 254 AND recipient_cc ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+[.][^[:space:]@,;<>]+$' AND lower(recipient_cc)<>lower(recipient_to))),
 subject text NOT NULL CHECK(length(btrim(subject)) BETWEEN 1 AND 240 AND subject !~ '[\r\n]'),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 12000),
 related_type text NOT NULL CHECK(related_type IN ('contact','lead','opportunity','project','estimate')),
 related_id uuid NOT NULL,
 contact_id uuid,
 reviewed_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE public.communication_draft_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.communication_draft_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.communication_draft_reviews TO authenticated;
CREATE POLICY draft_review_read ON public.communication_draft_reviews FOR SELECT TO authenticated
 USING ((author_id=auth.uid() OR public.is_admin()) AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY draft_review_insert ON public.communication_draft_reviews FOR INSERT TO authenticated
 WITH CHECK(author_id=auth.uid() AND public.can_write('work') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active)
 AND EXISTS(SELECT 1 FROM public.communications c WHERE c.id=communication_id AND c.actor_id=auth.uid()
 AND c.comm_type='EMAIL' AND c.direction='OUTBOUND' AND c.status='DRAFT_LOGGED'
 AND c.subject=communication_draft_reviews.subject AND c.body=communication_draft_reviews.body
 AND c.related_type=communication_draft_reviews.related_type AND c.related_id=communication_draft_reviews.related_id
 AND c.contact_id IS NOT DISTINCT FROM communication_draft_reviews.contact_id));
--> statement-breakpoint
CREATE FUNCTION public.save_reviewed_communication_draft(_id uuid,_type text,_record_id uuid,_contact_id uuid,_to text,_cc text,_subject text,_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid();
 saved public.communication_draft_reviews%ROWTYPE;
 label text;
 linked_contact uuid;
BEGIN
 IF actor IS NULL OR NOT COALESCE(public.can_write('work'),false) OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND is_active) THEN RAISE EXCEPTION 'Active employee work permission required'; END IF;
 IF _id IS NULL OR _record_id IS NULL THEN RAISE EXCEPTION 'Choose a saved record'; END IF;
 CASE _type
 WHEN 'contact' THEN SELECT concat_ws(' ',first_name,last_name),id INTO label,linked_contact FROM public.contacts WHERE id=_record_id;
 WHEN 'lead' THEN SELECT concat_ws(' ',lead_code,first_name,last_name),relationship_contact_id INTO label,linked_contact FROM public.leads WHERE id=_record_id;
 WHEN 'opportunity' THEN SELECT name,contact_id INTO label,linked_contact FROM public.opportunities WHERE id=_record_id;
 WHEN 'project' THEN SELECT name,contact_id INTO label,linked_contact FROM public.projects WHERE id=_record_id;
 WHEN 'estimate' THEN SELECT name,contact_id INTO label,linked_contact FROM public.estimates WHERE id=_record_id;
 ELSE RAISE EXCEPTION 'Unsupported linked record';
 END CASE;
 IF label IS NULL OR linked_contact IS DISTINCT FROM _contact_id THEN RAISE EXCEPTION 'Record or contact changed; reopen the composer'; END IF;
 SELECT * INTO saved FROM public.communication_draft_reviews WHERE communication_id=_id;
 IF FOUND THEN
  IF saved.author_id=actor AND saved.related_type=_type AND saved.related_id=_record_id AND saved.contact_id IS NOT DISTINCT FROM _contact_id AND saved.recipient_to=_to AND saved.recipient_cc IS NOT DISTINCT FROM _cc AND saved.subject=_subject AND saved.body=_body THEN RETURN _id; END IF;
  RAISE EXCEPTION 'Draft ID already used; start a new review';
 END IF;
 INSERT INTO public.communications(id,comm_type,direction,status,subject,body,related_type,related_id,related_label,contact_id,actor_id)
 VALUES(_id,'EMAIL','OUTBOUND','DRAFT_LOGGED',_subject,_body,_type,_record_id,label,linked_contact,actor);
 INSERT INTO public.communication_draft_reviews(communication_id,author_id,recipient_to,recipient_cc,subject,body,related_type,related_id,contact_id)
 VALUES(_id,actor,_to,_cc,_subject,_body,_type,_record_id,linked_contact);
 RETURN _id;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.save_reviewed_communication_draft(uuid,text,uuid,uuid,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_reviewed_communication_draft(uuid,text,uuid,uuid,text,text,text,text) TO authenticated;
