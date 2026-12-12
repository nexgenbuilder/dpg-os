-- Read through the existing owner credential. No operator writes.
create function dpg_agent_private.read_site_schedule(p_key uuid,p_digest text,p_dates date[])
returns jsonb language plpgsql stable security definer set search_path='' set row_security=on set timezone='America/Los_Angeles' as $$
declare payload jsonb;
begin
 if dpg_agent_private.rehearsal_actor(p_key,p_digest,array['workforce.read','finance.read','projects.read']) is null then return null; end if;
 if coalesce(cardinality(p_dates),0) not between 1 and 7 or array_ndims(p_dates)<>1
 or (select count(distinct d) from unnest(p_dates) d)<>cardinality(p_dates)
 or exists(select 1 from unnest(p_dates) d where not isfinite(d))
 or (select max(d)-min(d) from unnest(p_dates) d)>6 then raise exception 'Invalid work dates'; end if;
 -- The human agenda uses auth.uid(). Apply the operator gate above instead and use the same underlying rows.
 with jobs as (
 select id,name,project_code,city,target_completion from public.projects
 where project_code like 'DEMO-P-%' and status not in ('COMPLETE','CANCELLED')
 ), latest as (
 select distinct on(visit_id) visit_id,project_id,work_date,kind,partner,subject,starts,ends,state
 from public.site_visit_history order by visit_id,revision desc
 ), blocked as (
 select d from unnest(p_dates) d where d<current_date or exists(select 1 from public.workforce_period_closes c where d between c.period_start and c.period_end)
 ), occupied as (
 select employee_id,work_date,jsonb_array_length(allocations)=0 as canceled,
 (select coalesce(jsonb_agg(j.id),'[]') from jsonb_array_elements(allocations) a join jobs j on j.id=(a->>'project_id')::uuid) as projects
 from public.workforce_current_days where work_date=any(p_dates)
 )
 select jsonb_build_object('as_of_date',current_date,'dates',p_dates,'date_basis','America/Los_Angeles',
 'blocked_dates',array(select d from blocked order by d),
 'projects',coalesce((select jsonb_agg(j order by project_code) from jobs j),'[]'),
 'crews',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'foreman',foreman,'employee_ids',members) order by name) from public.workforce_crews where archived_at is null),'[]'),
 'roster',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'name',w.full_name,'available_dates',
 array(select d from unnest(p_dates) d where d not in(select * from blocked) and not exists(select 1 from occupied o where o.employee_id=w.id and o.work_date=d) order by d)) order by w.id)
 from public.workforce_employees w where w.is_active),'[]'),
 'occupied',coalesce((select jsonb_agg(o order by work_date,employee_id) from occupied o),'[]'),
 'visits',coalesce((select jsonb_agg(v order by work_date,starts,visit_id) from latest v join jobs j on j.id=v.project_id where work_date=any(p_dates) and state<>'canceled'),'[]'),
 'milestones',coalesce((select jsonb_agg(jsonb_build_object('project_id',m.project_id,'name',m.name,'due_date',m.due_date) order by m.due_date,m.id) from public.project_milestones m join jobs j on j.id=m.project_id where m.completed_at is null and m.due_date=any(p_dates)),'[]')
 ) into payload;
 if octet_length(payload::text)>200000 then raise exception 'Calendar too large. Request fewer dates.'; end if;
 return payload;
end $$;
revoke all on function dpg_agent_private.read_site_schedule(uuid,text,date[]) from public,anon,authenticated;
grant execute on function dpg_agent_private.read_site_schedule(uuid,text,date[]) to dpg_agent_metadata;

-- Both existing human checks must pass in one transaction. No partial schedule.
create function public.save_reviewed_site_schedule(_employees uuid[],_dates date[],_project_id uuid,_minutes integer,_rates jsonb,_project_name text,_visit uuid,_day date,_kind text,_partner text,_subject text,_starts integer,_ends integer)
returns integer language plpgsql security invoker set search_path='' as $$
declare saved integer;
begin
 if (_day=any(_dates)) is not true or _project_id is null then raise exception 'Select a visit on a scheduled project day'; end if;
 saved:=public.save_reviewed_workforce_schedule(_employees,_dates,_project_id,_minutes,_rates,_project_name);
 perform public.record_site_visit(_visit,0,_project_id,_kind,_partner,_subject,_day,_starts,_ends,'planned');
 return saved;
end $$;
revoke all on function public.save_reviewed_site_schedule(uuid[],date[],uuid,integer,jsonb,text,uuid,date,text,text,text,integer,integer) from public,anon,dpg_agent_metadata;
grant execute on function public.save_reviewed_site_schedule(uuid[],date[],uuid,integer,jsonb,text,uuid,date,text,text,text,integer,integer) to authenticated;
