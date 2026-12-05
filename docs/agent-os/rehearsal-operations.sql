-- Staging owner operational rehearsal. No provider secret, arbitrary query, or external send.
CREATE FUNCTION dpg_agent_private.rehearsal_actor(p_key uuid,p_digest text,p_scopes text[]) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
 SELECT c.employee_id FROM dpg_agent_private.credentials k
 JOIN dpg_agent_private.connections c ON c.id=k.connection_id
 JOIN dpg_agent_private.owner_preview_grants g ON g.connection_id=c.id AND g.employee_id=c.employee_id AND g.connection_revision=c.revision
 WHERE k.id=p_key AND k.digest=p_digest AND k.revoked_at IS NULL AND k.expires_at>statement_timestamp()
 AND c.status='active' AND c.expires_at>statement_timestamp() AND c.scopes @> p_scopes
 AND dpg_agent_private.verify_cloud_owner_identity(c.employee_id,NULL,false)
$$;
REVOKE ALL ON FUNCTION dpg_agent_private.rehearsal_actor(uuid,text,text[]) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION dpg_agent_private.read_rehearsal_workspace(p_key uuid,p_digest text,p_module text,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE required text[]; data jsonb;
BEGIN
 required:=CASE p_module WHEN 'customers' THEN ARRAY['crm.read'] WHEN 'projects' THEN ARRAY['projects.read'] WHEN 'invoices' THEN ARRAY['finance.read'] WHEN 'estimates' THEN ARRAY['estimating.read'] WHEN 'materials' THEN ARRAY['materials.read'] WHEN 'payroll' THEN ARRAY['workforce.read'] WHEN 'tasks' THEN ARRAY['work.read'] ELSE NULL END;
 IF required IS NULL OR p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR dpg_agent_private.rehearsal_actor(p_key,p_digest,required) IS NULL THEN RETURN NULL; END IF;
 CASE p_module
 WHEN 'customers' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT id,first_name,last_name,email,city,owner_id,notes FROM public.contacts ORDER BY id LIMIT 51 OFFSET p_offset)t;
 WHEN 'projects' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT id,project_code,name,status,contact_id,opportunity_id,property_id,contract_value,estimated_cost,progress,current_phase,target_completion FROM public.projects ORDER BY id LIMIT 51 OFFSET p_offset)t;
 WHEN 'invoices' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT v.id,v.invoice_number,v.project_id,v.contact_id,v.status,v.issue_date,v.due_date,v.subtotal,v.tax,v.total,v.milestone,(SELECT coalesce(sum(p.amount),0) FROM public.payments p WHERE p.invoice_id=v.id) AS collected,(SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.sort_order,l.id),'[]'::jsonb) FROM (SELECT id,description,quantity,unit_price,amount,sort_order FROM public.invoice_items WHERE invoice_id=v.id ORDER BY sort_order,id LIMIT 100)l) AS items FROM public.invoices v ORDER BY v.id LIMIT 51 OFFSET p_offset)t;
 WHEN 'estimates' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT e.id,e.estimate_code,e.name,e.opportunity_id,e.contact_id,v.id AS version_id,v.version_number,v.status,v.selling_price,v.projected_cost,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'quantity',s.quantity,'unit',s.unit_code,'lines',(SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.sort_order,l.id),'[]'::jsonb) FROM (SELECT id,line_type,description,quantity,unit_code,unit_cost,material_id,vendor_id,labor_class_id,sort_order,basis FROM public.estimate_cost_lines WHERE scope_id=s.id ORDER BY sort_order,id LIMIT 100)l)) ORDER BY s.sort_order,s.id),'[]'::jsonb) FROM (SELECT * FROM public.estimate_scopes WHERE version_id=v.id ORDER BY sort_order,id LIMIT 100)s) scopes FROM public.estimates e JOIN public.estimate_versions v ON v.estimate_id=e.id WHERE NOT e.is_archived ORDER BY e.id,v.version_number LIMIT 51 OFFSET p_offset)t;
 WHEN 'materials' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT m.id,m.name,m.sku,m.default_unit_code,m.default_unit_cost,m.preferred_vendor_id,(SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM (SELECT vendor_id,unit_code,cost_per_unit,effective_date,expiration_date,is_current FROM public.vendor_material_rates WHERE material_id=m.id ORDER BY effective_date DESC,id LIMIT 30)r) rates FROM public.materials m WHERE m.is_active ORDER BY m.id LIMIT 51 OFFSET p_offset)t;
 WHEN 'payroll' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT d.id,d.employee_id,w.full_name,d.work_date,d.project_id,d.scheduled_minutes,d.actual_minutes,d.hourly_rate_cents,d.burden_bps,d.confirmed_at FROM public.workforce_days d JOIN public.workforce_employees w ON w.id=d.employee_id ORDER BY d.work_date DESC,d.id LIMIT 51 OFFSET p_offset)t;
 WHEN 'tasks' THEN SELECT jsonb_agg(to_jsonb(t)) INTO data FROM (SELECT id,title,status,priority,assigned_to,due_at,related_type,related_id,related_label FROM public.tasks ORDER BY id LIMIT 51 OFFSET p_offset)t;
 END CASE;
 data:=coalesce(data,'[]'::jsonb);
 RETURN jsonb_build_object('module',p_module,'offset',p_offset,'has_more',jsonb_array_length(data)>50,'records',data-50);
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_rehearsal_workspace(uuid,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_rehearsal_workspace(uuid,text,text,integer) TO dpg_agent_metadata;

-- Draft actions are transactionally idempotent and limited to fictional rehearsal jobs.
CREATE FUNCTION dpg_agent_private.create_rehearsal_draft(p_key uuid,p_digest text,p_operation text,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE actor uuid; target uuid; draft uuid; child uuid; detail text; qty numeric; price numeric; amount numeric; contact uuid; property uuid; code text; request_id text; v_status text; required text[];
BEGIN
 required:=CASE p_operation WHEN 'create_invoice_draft' THEN ARRAY['finance.draft','finance.read','projects.read'] WHEN 'create_bid_draft' THEN ARRAY['estimating.draft','estimating.read','crm.read'] ELSE NULL END;
 IF required IS NULL THEN RETURN NULL; END IF;
 actor:=dpg_agent_private.rehearsal_actor(p_key,p_digest,required);
 IF actor IS NULL THEN RETURN NULL; END IF;
 request_id:=p_input->>'request_id'; detail:=btrim(p_input->>'description');
 IF request_id IS NULL OR request_id !~ '^[a-zA-Z0-9_-]{8,100}$' OR detail IS NULL OR length(detail) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Invalid draft request'; END IF;
 target:=(p_input->>'record_id')::uuid;
 draft:=md5('dpg-rehearsal-action:'||p_key::text||':'||p_operation||':'||request_id)::uuid;
 child:=md5(draft::text||':child')::uuid;
 IF p_operation='create_invoice_draft' THEN
  SELECT contact_id INTO contact FROM public.projects WHERE id=target AND project_code LIKE 'DEMO-P-%' AND status NOT IN ('CANCELLED','COMPLETE');
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active rehearsal project'; END IF;
  qty:=(p_input->>'quantity')::numeric; price:=(p_input->>'unit_price')::numeric;
  IF qty IS NULL OR price IS NULL OR qty<=0 OR qty>100000 OR price<0 OR price>1000000 OR qty*price>10000000 OR qty::text='NaN' OR price::text='NaN' THEN RAISE EXCEPTION 'Invalid amount'; END IF;
  amount:=round(qty*price,2); code:='DEMO-AI-INV-'||substr(draft::text,1,8);
  INSERT INTO public.invoices(id,invoice_number,project_id,contact_id,issue_date,due_date,status,milestone,subtotal,tax,total,notes) VALUES(draft,code,target,contact,current_date,current_date+30,'DRAFT',detail,amount,0,amount,'[DEMO] Agent-created draft; not sent. Review tax before issue.') ON CONFLICT(id) DO NOTHING;
  IF NOT EXISTS(SELECT 1 FROM public.invoices WHERE id=draft AND project_id=target AND status='DRAFT' AND total=amount AND milestone=detail) THEN RAISE EXCEPTION 'Request ID already used for a different or finalized draft'; END IF;
  INSERT INTO public.invoice_items(id,invoice_id,description,quantity,unit_price,amount,sort_order) VALUES(child,draft,detail,qty,price,amount,1) ON CONFLICT(id) DO NOTHING;
  IF NOT EXISTS(SELECT 1 FROM public.invoice_items WHERE id=child AND invoice_id=draft AND description=detail AND quantity=qty AND unit_price=price) THEN RAISE EXCEPTION 'Request ID reused with different invoice line'; END IF;
  RETURN jsonb_build_object('id',draft,'number',code,'status','DRAFT','total',amount,'sent',false);
 ELSE
  SELECT contact_id,property_id INTO contact,property FROM public.opportunities WHERE id=target AND opportunity_code LIKE 'DEMO-O-%' AND stage NOT IN ('WON','LOST');
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose an open rehearsal opportunity'; END IF;
  code:='DEMO-AI-EST-'||substr(draft::text,1,8);
  INSERT INTO public.estimates(id,estimate_code,name,opportunity_id,contact_id,property_id,description,created_by) VALUES(draft,code,'[DEMO] '||detail,target,contact,property,'Agent-created draft',actor) ON CONFLICT(id) DO NOTHING;
  IF NOT EXISTS(SELECT 1 FROM public.estimates WHERE id=draft AND opportunity_id=target AND name='[DEMO] '||detail) THEN RAISE EXCEPTION 'Request ID already used for a different estimate'; END IF;
  INSERT INTO public.estimate_versions(id,estimate_id,version_number,status,notes,created_by) VALUES(child,draft,1,'DRAFT','[DEMO] Add measured scope and verified costs before pricing.',actor) ON CONFLICT(id) DO NOTHING;
  SELECT status INTO v_status FROM public.estimate_versions WHERE id=child AND estimate_id=draft;
  IF v_status IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'Draft no longer editable'; END IF;
  RETURN jsonb_build_object('id',draft,'number',code,'version_id',child,'status','DRAFT','priced',false);
 END IF;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.create_rehearsal_draft(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.create_rehearsal_draft(uuid,text,text,jsonb) TO dpg_agent_metadata;