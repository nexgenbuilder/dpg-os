-- Independent staging owner pilot only. Ongoing consent is bound to connection revision.
create table dpg_agent_private.owner_preview_grants (
 connection_id uuid primary key,
 employee_id uuid not null,
 connection_revision integer not null check(connection_revision>0),
 granted_at timestamptz not null default now(),
 foreign key(connection_id,employee_id) references dpg_agent_private.connections(id,employee_id) on delete cascade
);
alter table dpg_agent_private.owner_preview_grants enable row level security;
revoke all on dpg_agent_private.owner_preview_grants from public,anon,authenticated;
grant select,insert,update,delete on dpg_agent_private.owner_preview_grants to dpg_agent_metadata;
create policy owner_preview_metadata_only on dpg_agent_private.owner_preview_grants
 for all to dpg_agent_metadata using(true) with check(true);

-- Current active session rather than a hard-coded fifteen-minute age limit.
create function dpg_agent_private.verify_owner_preview_session(p_owner uuid,p_session uuid)
returns boolean language sql stable security definer set search_path='' set row_security=on as $$
 select dpg_agent_private.verify_cloud_owner_identity(p_owner,null,false)
 and exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_owner
 and (s.not_after is null or s.not_after>statement_timestamp())
 and s.created_at<=statement_timestamp());
$$;
revoke all on function dpg_agent_private.verify_owner_preview_session(uuid,uuid) from public,anon,authenticated;
grant execute on function dpg_agent_private.verify_owner_preview_session(uuid,uuid) to dpg_agent_metadata;

-- No arbitrary SQL, role impersonation, service key, or browser refresh token.
-- Each branch has a fixed projection and checks the active credential, owner,
-- approved connection revision, expiry, and required scopes before reading.
create function dpg_agent_private.read_owner_preview_report(p_key uuid,p_digest text,p_operation text,p_project text default null)
returns jsonb language plpgsql stable security definer set search_path='' set row_security=on as $$
declare
 required_scopes text[];
 chosen uuid;
 matches jsonb;
begin
 required_scopes := case p_operation
 when 'discover' then array[]::text[]
 when 'business_snapshot' then array['crm.read','projects.read','finance.read','work.read']
 when 'sales_pipeline' then array['crm.read']
 when 'project_financials' then array['projects.read','finance.read']
 else null end;
 if required_scopes is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
 or not exists(
 select 1 from dpg_agent_private.credentials k
 join dpg_agent_private.connections c on c.id=k.connection_id
 join dpg_agent_private.owner_preview_grants g on g.connection_id=c.id and g.employee_id=c.employee_id and g.connection_revision=c.revision
 where k.id=p_key and k.digest=p_digest and k.revoked_at is null and k.expires_at>statement_timestamp()
 and c.status='active' and c.expires_at>statement_timestamp() and c.scopes @> required_scopes
 and dpg_agent_private.verify_cloud_owner_identity(c.employee_id,null,false)
 ) then return null; end if;
 if p_operation='discover' then return jsonb_build_object('ok',true); end if;
 if p_operation='sales_pipeline' then
 return jsonb_build_object('opportunities',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from
 (select id,name,opportunity_code,stage,estimated_value,probability,expected_close_date,next_action,next_action_at,last_activity_at,proposal_sent_at,city from public.opportunities order by id limit 20001) x),'[]'::jsonb));
 end if;
 if p_operation='business_snapshot' then
 return jsonb_build_object(
 'opportunities',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,name,opportunity_code,stage,estimated_value,last_activity_at,proposal_sent_at,next_action_at from public.opportunities order by id limit 20001)x),'[]'::jsonb),
 'projects',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,name,project_code,status,contract_value,estimated_cost,progress,current_phase,target_completion from public.projects order by id limit 20001)x),'[]'::jsonb),
 'invoices',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,invoice_number,status,total,due_date from public.invoices order by id limit 20001)x),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,invoice_id,amount,payment_date,project_id from public.payments order by id limit 20001)x),'[]'::jsonb),
 'tasks',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,title,status,due_at,priority,assigned_to,related_type,related_id,related_label from public.tasks order by id limit 20001)x),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,status,next_action_at from public.leads order by id limit 20001)x),'[]'::jsonb));
 end if;
 if p_project is null or length(trim(p_project))=0 or length(p_project)>200 then return jsonb_build_object('matches','[]'::jsonb); end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id),'[]'::jsonb) into matches from
 (select id,name,project_code,city,contract_value,estimated_cost,updated_at from public.projects
 where position(lower(replace(replace(trim(p_project),'%',''),'_','')) in lower(coalesce(name,'')))>0
 or position(lower(replace(replace(trim(p_project),'%',''),'_','')) in lower(coalesce(project_code,'')))>0
 or position(lower(replace(replace(trim(p_project),'%',''),'_','')) in lower(coalesce(city,'')))>0
 or position(lower(replace(replace(trim(p_project),'%',''),'_','')) in lower(coalesce(property_address,'')))>0
 order by updated_at desc,id limit 6)x;
 if jsonb_array_length(matches)<>1 then return jsonb_build_object('matches',matches); end if;
 chosen := (matches->0->>'id')::uuid;
 return jsonb_build_object('matches',matches,
 'budget', (select to_jsonb(x) from (select id,selling_price,projected_cost from public.project_original_budgets where project_id=chosen order by created_at desc,id limit 1)x),
 'invoices',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,invoice_number,status,total,issue_date,due_date from public.invoices where project_id=chosen order by id limit 20001)x),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from
 (select p.id,p.invoice_id,p.amount from public.payments p where exists(select 1 from public.invoices i where i.id=p.invoice_id and i.project_id=chosen) or (p.invoice_id is null and p.project_id=chosen) order by p.id limit 20001)x),'[]'::jsonb),
 'expenses',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,expense_id,amount from public.expense_project_cost_rows where project_id=chosen order by id limit 20001)x),'[]'::jsonb),
 'changeOrders',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,project_id,code,amount,status,cost_impact from public.change_orders where project_id=chosen order by id limit 20001)x),'[]'::jsonb));
end;
$$;
revoke all on function dpg_agent_private.read_owner_preview_report(uuid,text,text,text) from public,anon,authenticated;
grant execute on function dpg_agent_private.read_owner_preview_report(uuid,text,text,text) to dpg_agent_metadata;
