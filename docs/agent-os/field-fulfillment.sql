-- Independent demo pilot only. No supplier communications, stock or accounting postings.
create table dpg_agent_private.field_fulfillment (
 item_id uuid not null references public.material_list_items(id),
 revision integer not null check(revision>0),
 kind text not null check(kind in ('request','ordered','received','returned','credited')),
 qty numeric not null check(qty>0),
 reference text not null,
 snapshot jsonb,
 actor uuid not null references public.profiles(id),
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(item_id,revision),
 check ((kind='request')=(snapshot is not null))
);
create unique index field_fulfillment_reference on dpg_agent_private.field_fulfillment(item_id,kind,lower(reference));
alter table dpg_agent_private.field_fulfillment enable row level security;
revoke all on dpg_agent_private.field_fulfillment from public,anon,authenticated,dpg_agent_metadata;

create function dpg_agent_private.fulfillment_summary(target uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with totals as (
 select max(revision) revision,
 coalesce(sum(qty) filter(where kind='request'),0) requested,
 coalesce(sum(qty) filter(where kind='ordered'),0) ordered,
 coalesce(sum(qty) filter(where kind='received'),0) received,
 coalesce(sum(qty) filter(where kind='returned'),0) returned,
 coalesce(sum(qty) filter(where kind='credited'),0) credited
 from dpg_agent_private.field_fulfillment where item_id=target
 )
 select jsonb_build_object('revision',revision,'requested',requested::text,'ordered',ordered::text,
 'received',received::text,'returned',returned::text,'credited',credited::text,
 'awaiting_order',(requested-ordered)::text,'awaiting_delivery',(ordered-received)::text,
 'net_received',(received-returned)::text,'awaiting_credit',(returned-credited)::text,
 'recent',(select jsonb_agg(x order by revision desc) from (
 select revision,kind,qty::text quantity,reference,recorded_at from dpg_agent_private.field_fulfillment
 where item_id=target order by revision desc limit 10) x))
 from totals where revision is not null;
$$;
revoke all on function dpg_agent_private.fulfillment_summary(uuid) from public,anon,authenticated,dpg_agent_metadata;

create function dpg_agent_private.tracked_supply(job uuid,target_list uuid,skip_rows int)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(case when f.snapshot is null then x.line else
   f.snapshot || jsonb_build_object('fulfillment',dpg_agent_private.fulfillment_summary(f.item_id),
   'mapping_changed',f.snapshot is distinct from x.line) end order by x.ordinal),'[]'::jsonb)
 from jsonb_array_elements(dpg_agent_private.field_supply_plan(job,target_list,skip_rows)) with ordinality x(line,ordinal)
 left join dpg_agent_private.field_fulfillment f on f.item_id=(x.line->>'item_id')::uuid and f.revision=1;
$$;
revoke all on function dpg_agent_private.tracked_supply(uuid,uuid,int) from public,anon,authenticated,dpg_agent_metadata;

create function public.record_field_fulfillment(p_item uuid,p_revision integer,p_kind text,p_quantity text,p_reference text,p_review uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 current_list uuid; current_job uuid; line jsonb; original jsonb; progress jsonb;
 q numeric; ticket text:=btrim(p_reference); prior dpg_agent_private.field_fulfillment%rowtype;
 row_offset int; actor_id uuid:=auth.uid();
begin
 if actor_id is null or public.can_write('projects') is not true or public.can_write('inventory') is not true then
   raise exception 'Project and inventory permissions required';
 end if;
 if p_revision is null or p_revision<0 or p_kind is null or p_kind not in ('request','ordered','received','returned','credited') or
    coalesce(p_quantity,'') !~ '^[0-9]{1,12}([.][0-9]{1,6})?$' or p_review is null or
    ticket is null or length(ticket) not between 1 and 100 or ticket ~ '[[:cntrl:]]' then raise exception 'Check quantity, action and reference'; end if;
 q:=p_quantity::numeric;
 if q<=0 then raise exception 'Positive quantity required'; end if;
 select l.id,p.id into current_list,current_job from public.material_list_items i
 join public.material_lists l on l.id=i.material_list_id join public.projects p on p.id=l.project_id
 where i.id=p_item and l.client_signed_at is not null and l.stage in ('client_signed','assigned_to_coordinator','sent_to_vendor')
 and p.project_code like 'DEMO-P-%' and p.status not in ('COMPLETE','CANCELLED')
 for update of i for share of p,l;
 if not found then raise exception 'Open signed demo list required'; end if;
 select snapshot into original from dpg_agent_private.field_fulfillment where item_id=p_item and revision=1;
 select * into prior from dpg_agent_private.field_fulfillment where item_id=p_item and kind=p_kind and lower(reference)=lower(ticket);
 if found then
   if prior.qty=q and prior.actor=actor_id and prior.revision=p_revision+1 and original->>'source_review'=p_review::text then
     return dpg_agent_private.fulfillment_summary(p_item);
   end if;
   raise exception 'Reference already used on this line';
 end if;
 progress:=dpg_agent_private.fulfillment_summary(p_item);
 if p_revision<>coalesce((progress->>'revision')::int,0) then raise exception 'Refresh the handoff before recording another event'; end if;
 if p_kind in ('request','ordered') then
   select count(*)::int into row_offset from public.material_list_items a join public.material_list_items b on b.id=p_item
   where a.material_list_id=current_list and (a.sort_order,a.id)<(b.sort_order,b.id);
   line:=dpg_agent_private.field_supply_plan(null,current_list,row_offset)->0;
   if line->>'item_id' is distinct from p_item::text or line->>'purchase_quantity' is null or
     (original is not null and original is distinct from line) then raise exception 'Recheck the supplier mapping'; end if;
 end if;
 if p_kind='request' then
   if original is not null or q>(line->>'purchase_quantity')::numeric then raise exception 'Request exceeds signed plan or already exists'; end if;
   original:=line;
 elsif original is null then raise exception 'Create an internal request first';
 elsif p_kind='ordered' and q>(progress->>'awaiting_order')::numeric then raise exception 'Exceeds remaining request';
 elsif p_kind='received' and q>(progress->>'awaiting_delivery')::numeric then raise exception 'Exceeds outstanding order';
 elsif p_kind='returned' and q>(progress->>'net_received')::numeric then raise exception 'Exceeds net deliveries';
 elsif p_kind='credited' and q>(progress->>'awaiting_credit')::numeric then raise exception 'Exceeds uncredited returns';
 end if;
 if original->>'source_review' is distinct from p_review::text then raise exception 'Supplier review changed'; end if;
 if original->>'status'='packaged' and trunc(q)<>q then raise exception 'Use whole packages'; end if;
 insert into dpg_agent_private.field_fulfillment(item_id,revision,kind,qty,reference,snapshot,actor)
 values(p_item,p_revision+1,p_kind,q,ticket,case when p_kind='request' then original end,actor_id);
 return dpg_agent_private.fulfillment_summary(p_item);
end $$;
revoke all on function public.record_field_fulfillment(uuid,integer,text,text,text,uuid) from public,anon,authenticated,dpg_agent_metadata;
grant execute on function public.record_field_fulfillment(uuid,integer,text,text,text,uuid) to authenticated;
create or replace function public.field_supply_plan(p_list uuid,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or public.can_write('projects') is not true then
    raise exception 'Project write access required';
  end if;
  if p_list is null or p_offset is null or p_offset not between 0 and 2097152 then raise exception 'Invalid page'; end if;
  return dpg_agent_private.tracked_supply(null,p_list,p_offset);
end $$;
revoke all on function public.field_supply_plan(uuid,integer) from public,anon,authenticated;
grant execute on function public.field_supply_plan(uuid,integer) to authenticated;

create or replace function dpg_agent_private.read_cost_workspace(p_key uuid,p_digest text,p jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare page_start int;
begin
 if dpg_agent_private.rehearsal_actor(p_key,p_digest,array['materials.read','finance.read','projects.read','estimating.read']) is null then return null; end if;
 if p->>'mode'='supply_plan' then
   page_start:=(p->>'offset')::int;
   if page_start is null or page_start not between 0 and 2097152 or nullif(p->>'query','') is null then raise exception 'Provide a project ID and offset'; end if;
   return dpg_agent_private.tracked_supply((p->>'query')::uuid,null,page_start);
 end if;
 return dpg_agent_private.cost_read(p,true);
end $$;
revoke all on function dpg_agent_private.read_cost_workspace(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function dpg_agent_private.read_cost_workspace(uuid,text,jsonb) to dpg_agent_metadata;
