-- Candidate for independent staging. Apply as a single transaction after review.
-- Serialize item edits with signature updates by locking the parent list.
create or replace function public.guard_field_list()
returns trigger language plpgsql security invoker set search_path = pg_catalog as $$
declare
  parent_id uuid;
  parent public.material_lists%rowtype;
begin
  if public.can_write('projects') is not true then
    raise exception 'Project write access required';
  end if;
  if tg_table_name = 'work_orders' then
    if old.project_id is distinct from new.project_id and
       exists(select 1 from public.material_lists where work_order_id=old.id) then
      raise exception 'Cannot reassign a work order with linked lists';
    end if;
    return new;
  end if;
  if tg_table_name = 'material_list_items' then
    if tg_op = 'UPDATE' and old.material_list_id is distinct from new.material_list_id then
      raise exception 'Cannot move a material between lists';
    end if;
    parent_id := case when tg_op = 'DELETE' then old.material_list_id else new.material_list_id end;
    select * into parent from public.material_lists where id=parent_id for update;
    if not found or parent.stage <> 'draft' or parent.client_signed_at is not null or parent.client_signed_by is not null then
      raise exception 'Edit materials only on an unsigned draft';
    end if;
    if tg_op='DELETE' then return old; end if;
    if new.quantity <= 0 or new.quantity::text in ('NaN','Infinity','-Infinity') or btrim(new.unit)='' or btrim(new.name)='' then
      raise exception 'Check material, quantity and unit';
    end if;
    return new;
  end if;

  if tg_op <> 'INSERT' and (old.client_signed_at is not null or old.client_signed_by is not null
      or old.stage in ('client_signed','assigned_to_coordinator','sent_to_vendor')) then
    if tg_op='DELETE' or new.stage in ('draft','ready_for_walkthrough')
       or (to_jsonb(new) - array['stage','assigned_to','vendor_coordinator_id','updated_at'])
          is distinct from (to_jsonb(old) - array['stage','assigned_to','vendor_coordinator_id','updated_at']) then
      raise exception 'Signed list is locked. Create a new draft for revisions';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if new.work_order_id is not null then
    perform 1 from public.work_orders w where w.id=new.work_order_id
      and w.project_id is not distinct from new.project_id for share;
    if not found then raise exception 'Work order must belong to the same project'; end if;
  end if;
  if new.stage in ('client_signed','assigned_to_coordinator','sent_to_vendor') and new.client_signed_at is null then
    raise exception 'Record client signature before vendor coordination';
  end if;
  if tg_op='INSERT' and new.stage <> 'draft' then
    raise exception 'Start with a draft';
  end if;
  if new.stage in ('draft','ready_for_walkthrough') and (new.client_signed_at is not null or new.client_signed_by is not null) then
    raise exception 'Signature requires a completed walkthrough';
  end if;
  if tg_op='UPDATE' and old.stage in ('draft','ready_for_walkthrough') and old.stage<>new.stage then
    if not ((old.stage='draft' and new.stage='ready_for_walkthrough') or
            (old.stage='ready_for_walkthrough' and new.stage in ('draft','client_signed'))) then
      raise exception 'Complete walkthrough before signature';
    end if;
    if new.stage<>'draft' and not exists(select 1 from public.material_list_items where material_list_id=old.id) then
      raise exception 'Add materials before walkthrough';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_field_list() from public,anon,authenticated;
create or replace trigger guard_field_list before insert or update or delete on public.material_lists
for each row execute function public.guard_field_list();
create or replace trigger guard_field_items before insert or update or delete on public.material_list_items
for each row execute function public.guard_field_list();
create or replace trigger guard_field_order before update of project_id on public.work_orders
for each row execute function public.guard_field_list();
