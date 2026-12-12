-- Independent staging. Run the complete file in one transaction.
alter table public.material_lists add column if not exists selection_revision bigint not null default 0;
alter table public.material_list_items
  add column if not exists alternatives jsonb not null default '[]',
  add column if not exists selected_option integer,
  add column if not exists choice_revision bigint not null default 0,
  add column if not exists choice_by uuid,
  add column if not exists choice_at timestamptz;
-- Candidate for independent staging. Apply as a single transaction after review.
-- Serialize item edits with signature updates by locking the parent list.
create or replace function public.guard_field_list()
returns trigger language plpgsql security invoker set search_path = pg_catalog as $$
declare
  parent_id uuid;
  opt jsonb;
  n int;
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
    if not found or parent.stage not in ('draft','ready_for_walkthrough') or parent.client_signed_at is not null or parent.client_signed_by is not null then
      raise exception 'Edit materials only on an unsigned draft';
    end if;
    if parent.stage='ready_for_walkthrough' and (tg_op<>'UPDATE' or
        (to_jsonb(new)-'selected_option') is distinct from (to_jsonb(old)-'selected_option')) then
      raise exception 'Edit materials only on an unsigned draft';
    end if;
    update public.material_lists set selection_revision=selection_revision+1 where id=parent_id;
    if not found then raise exception 'List unavailable'; end if;
    if tg_op='DELETE' then return old; end if;
    n:=jsonb_array_length(new.alternatives);
    if n=1 or n>10 then raise exception 'Provide 2 to 10 alternatives'; end if;
    for opt in select value from jsonb_array_elements(new.alternatives) loop
      if jsonb_typeof(opt)<>'object' or opt - array['label','supplier','sku','source','client_cents'] <> '{}'::jsonb
        or exists(select 1 from unnest(array['label','supplier','sku']) k where jsonb_typeof(opt->k) is distinct from 'string' or length(btrim(opt->>k)) not between 1 and 120)
        or (opt ? 'client_cents')<>(opt ? 'source')
        or (opt ? 'source' and (jsonb_typeof(opt->'source')<>'string' or length(btrim(opt->>'source')) not between 1 and 120 or jsonb_typeof(opt->'client_cents')<>'number' or (opt->>'client_cents') !~ '^[0-9]{1,9}$')) then
        raise exception 'Invalid product or client price evidence';
      end if;
    end loop;
    if exists(select 1 from jsonb_array_elements(new.alternatives) x group by lower(btrim(x->>'supplier')),lower(btrim(x->>'sku')) having count(*)>1) then
      raise exception 'Duplicate supplier SKU';
    end if;
    new.choice_revision:=case when tg_op='INSERT' then 0 else old.choice_revision+1 end;
    if tg_op='INSERT' or old.alternatives is distinct from new.alternatives then
      if new.selected_option is not null then raise exception 'Review alternatives before choosing'; end if;
    end if;
    if new.selected_option is not null then
      if parent.stage<>'ready_for_walkthrough' or new.selected_option not between 1 and n then raise exception 'Invalid walkthrough choice'; end if;
      opt:=new.alternatives->(new.selected_option-1);
      new.spec:=(opt->>'label')||' · SKU '||(opt->>'sku');
      new.vendor_name:=opt->>'supplier';
      new.choice_by:=auth.uid();
      new.choice_at:=clock_timestamp();
    else
      if n>0 or (tg_op='UPDATE' and old.selected_option is not null) then
        new.spec:=null; new.vendor_name:=null;
      end if;
      new.choice_by:=null; new.choice_at:=null;
    end if;
    if new.quantity <= 0 or new.quantity::text in ('NaN','Infinity','-Infinity') or btrim(new.unit)='' or btrim(new.name)='' then
      raise exception 'Check material, quantity and unit';
    end if;
    return new;
  end if;

  if tg_op='UPDATE' and new.stage='client_signed' and old.stage<>'client_signed'
    and exists(select 1 from public.material_list_items where material_list_id=old.id and alternatives<>'[]'::jsonb and selected_option is null) then
    raise exception 'Resolve material choices before sign-off';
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
