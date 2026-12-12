-- Internal Pacific-time planning only. Never posts goods received, payroll or commitments.
create table public.site_visit_history (
 visit_id uuid not null, revision integer not null check(revision>0),
 project_id uuid not null references public.projects(id),
 kind text not null check(kind in ('delivery','subcontractor')),
 partner text not null check(length(btrim(partner)) between 1 and 100 and partner !~ '[[:cntrl:]]'),
 subject text not null check(length(btrim(subject)) between 1 and 160 and subject !~ '[[:cntrl:]]'),
 work_date date not null check(isfinite(work_date)),
 starts integer not null check(starts>=0),
 ends integer not null check(ends<=1439 and ends>starts),
 state text not null check(state in ('planned','confirmed','canceled')),
 actor uuid not null references public.profiles(id),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(visit_id,revision)
);
alter table public.site_visit_history enable row level security;
revoke all on public.site_visit_history from public,anon,authenticated;
grant select on public.site_visit_history to authenticated;
create policy site_schedule_read on public.site_visit_history for select to authenticated using (
 public.can_write('finance') and exists(select 1 from public.profiles where id=auth.uid() and is_active)
 and exists(select 1 from public.projects p where p.id=project_id and p.project_code like 'DEMO-P-%')
);
create view public.site_agenda with (security_invoker=true) as
with jobs as (
 select id,target_completion from public.projects where project_code like 'DEMO-P-%'
 and status not in ('COMPLETE','CANCELLED') and public.can_write('finance')
 and exists(select 1 from public.profiles where id=auth.uid() and is_active)
), latest as (
 select distinct on (visit_id) * from public.site_visit_history order by visit_id,revision desc
)
select 'visit-'||v.visit_id as id,v.visit_id,v.revision,v.project_id,v.kind,v.partner,v.subject,v.work_date,v.starts,v.ends,v.state
from latest v join jobs j on j.id=v.project_id where v.state<>'canceled'
union all
select 'target-'||j.id,null,0,j.id,'target',null,'Target completion',j.target_completion,null,null,'open'
from jobs j where j.target_completion is not null
union all
select 'milestone-'||m.id,null,0,m.project_id,'milestone',null,m.name,m.due_date,null,null,'open'
from public.project_milestones m join jobs j on j.id=m.project_id where m.completed_at is null and m.due_date is not null;
revoke all on public.site_agenda from public,anon,authenticated;
grant select on public.site_agenda to authenticated;

create function public.record_site_visit(_visit uuid,_revision integer,_project uuid,_kind text,_partner text,_subject text,_day date,_starts integer,_ends integer,_state text)
returns integer language plpgsql security definer set search_path='' as $$
declare prior public.site_visit_history%rowtype;
begin
 if public.can_write('projects') is not true or public.can_write('finance') is not true
 or not exists(select 1 from public.profiles where id=auth.uid() and is_active)
 then raise exception 'Active project and finance permissions required'; end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'Read committed required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(1471039271,87);
 perform 1 from public.projects where id=_project and project_code like 'DEMO-P-%' and status not in ('COMPLETE','CANCELLED') for share;
 if not found then raise exception 'Open demo project required'; end if;
 select * into prior from public.site_visit_history where visit_id=_visit order by revision desc limit 1;
 if _revision is distinct from coalesce(prior.revision,0) or prior.state='canceled'
 or (prior.revision is null and _state<>'planned') or (prior.revision is not null and
 (prior.project_id<>_project or prior.kind<>_kind or prior.partner<>btrim(_partner) or prior.subject<>btrim(_subject)
 or (_state<>'planned' and (prior.work_date<>_day or prior.starts<>_starts or prior.ends<>_ends))))
 then raise exception 'Refresh the visit before changing it'; end if;
 if _state<>'canceled' and exists (
 select 1 from (select distinct on (visit_id) * from public.site_visit_history order by visit_id,revision desc) x
 where x.visit_id<>_visit and x.state<>'canceled' and x.work_date=_day and x.starts<_ends and _starts<x.ends
 and lower(regexp_replace(x.partner,'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(_partner),'[[:space:]]+',' ','g'))
 and ((x.kind='subcontractor' and _kind='subcontractor') or
 (x.kind=_kind and x.project_id=_project and lower(x.subject)=lower(btrim(_subject))))
 ) then raise exception 'Overlapping visit'; end if;
 insert into public.site_visit_history(visit_id,revision,project_id,kind,partner,subject,work_date,starts,ends,state,actor)
 values(_visit,_revision+1,_project,_kind,btrim(_partner),btrim(_subject),_day,_starts,_ends,_state,auth.uid());
 return _revision+1;
end $$;
revoke all on function public.record_site_visit(uuid,integer,uuid,text,text,text,date,integer,integer,text) from public,anon;
grant execute on function public.record_site_visit(uuid,integer,uuid,text,text,text,date,integer,integer,text) to authenticated;
