-- First external action workflow. Agents may request a self-assigned task;
-- only a separately authenticated employee may decide the immutable request.
CREATE TABLE public.agent_task_requests (
 id uuid PRIMARY KEY,
 employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
 connection_id uuid NOT NULL,
 connection_revision integer NOT NULL CHECK(connection_revision>0),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 200),
 description text NOT NULL CHECK(length(description)<=1000),
 priority public.priority_level NOT NULL,
 due_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
 decided_at timestamptz,
 FOREIGN KEY(connection_id,employee_id) REFERENCES dpg_agent_private.connections(id,employee_id)
);
--> statement-breakpoint
ALTER TABLE public.agent_task_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agent_task_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.agent_task_requests TO authenticated;
GRANT UPDATE(status) ON public.agent_task_requests TO authenticated;
CREATE POLICY own_agent_task_read ON public.agent_task_requests FOR SELECT TO authenticated
 USING(employee_id=auth.uid() AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY own_agent_task_request ON public.agent_task_requests FOR INSERT TO authenticated
 WITH CHECK(employee_id=auth.uid() AND public.can_write('work') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
CREATE POLICY own_agent_task_decision ON public.agent_task_requests FOR UPDATE TO authenticated
 USING(employee_id=auth.uid() AND auth.jwt()->>'aal'='aal2' AND public.can_write('work') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active))
 WITH CHECK(employee_id=auth.uid() AND auth.jwt()->>'aal'='aal2' AND public.can_write('work') AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active));
--> statement-breakpoint
CREATE FUNCTION public.guard_agent_task_request() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NEW.employee_id IS DISTINCT FROM auth.uid() OR NOT COALESCE(public.can_write('work'),false)
 OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND is_active) THEN RAISE EXCEPTION 'Active employee work permission required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.due_at<=now() THEN RAISE EXCEPTION 'Choose a future deadline'; END IF;
  NEW.status:='PENDING';NEW.created_at:=now();NEW.expires_at:=now()+interval '15 minutes';NEW.decided_at:=NULL;
  RETURN NEW;
 END IF;
 IF auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN RAISE EXCEPTION 'Verified authenticator required'; END IF;
 IF OLD.status<>'PENDING' OR OLD.expires_at<=now() OR NEW.status NOT IN ('APPROVED','REJECTED') THEN RAISE EXCEPTION 'Request is no longer pending'; END IF;
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.employee_id IS DISTINCT FROM OLD.employee_id OR NEW.connection_id IS DISTINCT FROM OLD.connection_id
 OR NEW.connection_revision IS DISTINCT FROM OLD.connection_revision OR NEW.title IS DISTINCT FROM OLD.title OR NEW.description IS DISTINCT FROM OLD.description
 OR NEW.priority IS DISTINCT FROM OLD.priority OR NEW.due_at IS DISTINCT FROM OLD.due_at OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.expires_at IS DISTINCT FROM OLD.expires_at THEN RAISE EXCEPTION 'Request arguments cannot be changed'; END IF;
 NEW.decided_at:=now();
 IF NEW.status='APPROVED' THEN
  IF OLD.due_at<=now() THEN RAISE EXCEPTION 'Task deadline has passed'; END IF;
  INSERT INTO public.tasks(id,title,description,priority,due_at,task_type,status,assigned_to,created_by)
   VALUES(OLD.id,OLD.title,NULLIF(OLD.description,''),OLD.priority,OLD.due_at,'FOLLOW_UP','OPEN',OLD.employee_id,OLD.employee_id);
 END IF;
 INSERT INTO public.audit_events(actor_id,action,record_type,record_id,record_label,new_value)
 VALUES(OLD.employee_id,'AGENT_TASK_'||NEW.status,'agent_task_request',OLD.id,OLD.title,
  jsonb_build_object('connection_id',OLD.connection_id,'connection_revision',OLD.connection_revision,'priority',OLD.priority,'due_at',OLD.due_at,'status',NEW.status)::text);
 RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.guard_agent_task_request() FROM PUBLIC,anon;
CREATE TRIGGER guard_agent_task_request BEFORE INSERT OR UPDATE ON public.agent_task_requests FOR EACH ROW EXECUTE FUNCTION public.guard_agent_task_request();
