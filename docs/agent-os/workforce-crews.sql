-- Shared selection templates only. Assignments remain in workforce_days.
create table public.workforce_crews (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 60 and name=btrim(name) and name !~ '[[:cntrl:]]'),
 members uuid[] not null check (cardinality(members) between 1 and 100),
 foreman uuid not null references public.workforce_employees(id),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 archived_at timestamptz,
 archived_by uuid references public.profiles(id),
 check (foreman=any(members)),
 check ((archived_at is null)=(archived_by is null))
);
create unique index workforce_crews_active_name on public.workforce_crews(lower(name)) where archived_at is null;
alter table public.workforce_crews enable row level security;
revoke all on public.workforce_crews from public,anon,authenticated;
grant select on public.workforce_crews to authenticated;
create policy finance_crew_read on public.workforce_crews for select to authenticated using (
 public.can_write('finance') and exists(select 1 from public.profiles where id=auth.uid() and is_active)
);

create function public.save_workforce_crew(_name text,_members uuid[],_foreman uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if public.can_write('finance') is not true or not exists(select 1 from public.profiles where id=auth.uid() and is_active)
 then raise exception 'Active finance permission required'; end if;
 if coalesce(cardinality(_members),0) not between 1 and 100 or array_ndims(_members)<>1
 or (_foreman=any(_members)) is not true or (select count(distinct x) from unnest(_members) x)<>cardinality(_members)
 then raise exception 'Select distinct crew members including the foreman'; end if;
 perform id from public.workforce_employees where id=any(_members) and is_active order by id for share;
 if (select count(*) from public.workforce_employees where id=any(_members) and is_active)<>cardinality(_members)
 then raise exception 'Refresh the active roster'; end if;
 insert into public.workforce_crews(name,members,foreman,created_by)
 values(btrim(_name),_members,_foreman,auth.uid()) returning id into saved;
 return saved;
end $$;

create function public.archive_workforce_crew(_crew uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if public.can_write('finance') is not true or not exists(select 1 from public.profiles where id=auth.uid() and is_active)
 then raise exception 'Active finance permission required'; end if;
 update public.workforce_crews set archived_at=now(),archived_by=auth.uid() where id=_crew and archived_at is null;
 return found;
end $$;
revoke all on function public.save_workforce_crew(text,uuid[],uuid),public.archive_workforce_crew(uuid) from public,anon;
grant execute on function public.save_workforce_crew(text,uuid[],uuid),public.archive_workforce_crew(uuid) to authenticated;
