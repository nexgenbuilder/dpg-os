-- Pilot only. A pin is a project location, never an employee location.
create table public.crew_site_pins(
 project_id uuid not null references public.projects(id),
 revision integer not null check(revision>0),
 property_id uuid not null,
 city text not null,
 latitude numeric(9,6),
 longitude numeric(9,6),
 created_at timestamptz not null default now(),
 created_by uuid not null references public.profiles(id),
 primary key(project_id,revision),
 check ((latitude is null)=(longitude is null)),
 check (latitude between 36 and 39 and longitude between -124 and -120)
);
alter table public.crew_site_pins enable row level security;
revoke all on public.crew_site_pins from public,anon,authenticated;
grant select on public.crew_site_pins to authenticated;
create policy crew_pin_read on public.crew_site_pins for select to authenticated using (
 public.can_write('finance') and exists(select 1 from public.profiles where id=auth.uid() and is_active)
 and exists(select 1 from public.projects p where p.id=project_id and p.project_code like 'DEMO-P-%')
);
create view public.crew_map_sites with (security_invoker=true) as
select p.id,p.city,p.property_id,p.status,coalesce(s.revision,0) as revision,
 case when s.property_id=p.property_id and s.city=p.city then s.latitude end as latitude,
 case when s.property_id=p.property_id and s.city=p.city then s.longitude end as longitude
from public.projects p left join lateral (
 select * from public.crew_site_pins h where h.project_id=p.id order by revision desc limit 1
) s on true
where p.project_code like 'DEMO-P-%' and public.can_write('finance')
 and exists(select 1 from public.profiles where id=auth.uid() and is_active);
revoke all on public.crew_map_sites from public,anon,authenticated;
grant select on public.crew_map_sites to authenticated;

create function public.record_crew_site_pin(_project uuid,_property uuid,_city text,_revision integer,_latitude numeric,_longitude numeric)
returns integer language plpgsql security definer set search_path='' as $$
declare current_revision integer;
begin
 if public.can_write('finance') is not true or public.can_write('projects') is not true
 or not exists(select 1 from public.profiles where id=auth.uid() and is_active)
 then raise exception 'Active project and finance permissions required'; end if;
 perform 1 from public.projects where id=_project and property_id=_property and city=_city
 and project_code like 'DEMO-P-%' and status not in ('COMPLETE','CANCELLED') for update;
 if not found then raise exception 'Refresh the open demo project'; end if;
 select coalesce(max(revision),0) into current_revision from public.crew_site_pins where project_id=_project;
 if _revision is distinct from current_revision then raise exception 'Refresh the map before changing this pin'; end if;
 insert into public.crew_site_pins(project_id,revision,property_id,city,latitude,longitude,created_by)
 values(_project,current_revision+1,_property,_city,_latitude,_longitude,auth.uid());
 return current_revision+1;
end $$;
revoke all on function public.record_crew_site_pin(uuid,uuid,text,integer,numeric,numeric) from public,anon;
grant execute on function public.record_crew_site_pin(uuid,uuid,text,integer,numeric,numeric) to authenticated;
