-- Signed demand only. Never return private document content or internal costs.
create or replace function dpg_agent_private.field_supply_plan(
  job uuid, target_list uuid, skip_rows int
) returns jsonb language sql stable security definer set search_path='' as $$
with demand as (
  select l.project_id,l.id list_id,l.title,i.id item_id,i.name,i.quantity,i.unit,
         btrim(i.vendor_name) supplier,
         btrim(i.alternatives->(i.selected_option-1)->>'sku') sku,
         i.sort_order
    from public.material_lists l join public.projects p on p.id=l.project_id
    join public.material_list_items i on i.material_list_id=l.id
   where p.project_code like 'DEMO-P-%' and l.client_signed_at is not null
     and l.stage in ('client_signed','assigned_to_coordinator','sent_to_vendor')
     and ((job is not null and l.project_id=job) or (target_list is not null and l.id=target_list))
   order by l.id,i.sort_order,i.id limit 30 offset skip_rows
), matched as (
  select d.*,v.matches,v.vendor,v.vendor_id,m.products,m.material,m.material_id,
         m.factor,m.pack,m.canonical,m.review,
         case
           when coalesce(d.supplier,'')='' then 'supplier_missing'
           when v.matches=0 then 'supplier_unknown'
           when v.matches>1 then 'supplier_conflict'
           when coalesce(d.sku,'')='' then 'sku_missing'
           when m.products=0 then 'sku_unknown'
           when m.products>1 then 'pack_conflict'
           when upper(btrim(d.unit))<>upper(m.canonical) then 'unit_conflict'
           when d.quantity<=0 or d.quantity::text in ('NaN','Infinity','-Infinity') then 'quantity_invalid'
           when m.pack=upper(m.canonical) and m.factor=1 then 'direct'
           when m.pack in ('BOX','BAG','PALLET','CASE','PACK','ROLL','BUNDLE','CARTON') then 'packaged'
           else 'pack_review' end status
  from demand d
  cross join lateral (
    select count(*) matches,min(x.name) vendor,min(x.id::text)::uuid vendor_id
    from public.vendors x where x.is_active and (
      lower(btrim(x.name))=lower(d.supplier) or exists(
        select 1 from dpg_agent_private.cost_aliases a
        join dpg_agent_private.cost_reviews r on r.id=a.source_review and r.decision='approved'
        where a.alias=lower(d.supplier) and a.vendor_id=x.id))
  ) v
  cross join lateral (
    select count(*) products,min(c.name) material,min(c.id::text)::uuid material_id,
           min(m.factor) factor,min(m.observed_unit) pack,min(m.canonical_unit) canonical,
           min(m.source_review::text) review
    from dpg_agent_private.cost_mappings m
    join public.materials c on c.id=m.material_id and c.is_active and c.default_unit_code=m.canonical_unit
    join dpg_agent_private.cost_reviews r on r.id=m.source_review and r.decision='approved'
    where v.matches=1 and m.vendor_id=v.vendor_id and m.sku=d.sku
  ) m
), calculated as (
  select *,case when status='direct' then quantity
                when status='packaged' then div(quantity,factor)+case when mod(quantity,factor)>0 then 1 else 0 end end buy
  from matched
)
select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
  'project_id',project_id,'list_id',list_id,'list_title',title,'item_id',item_id,
  'name',name,'required',quantity::text,'unit',unit,'supplier',supplier,'sku',sku,'status',status,
  'vendor',case when matches=1 then vendor end,'vendor_id',case when matches=1 then vendor_id end,
  'material',case when products=1 then material end,'material_id',case when products=1 then material_id end,
  'source_review',case when products=1 then review end,
  'purchase_unit',case when buy is not null then pack end,'purchase_quantity',trim_scale(buy)::text,
  'units_per_pack',case when buy is not null then trim_scale(factor)::text end,
  'surplus',trim_scale(buy*factor-quantity)::text
)) order by list_id,sort_order,item_id),'[]'::jsonb) from calculated;
$$;
revoke all on function dpg_agent_private.field_supply_plan(uuid,uuid,int) from public,anon,authenticated,dpg_agent_metadata;

create or replace function public.field_supply_plan(p_list uuid,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or public.can_write('projects') is not true then
    raise exception 'Project write access required';
  end if;
  if p_list is null or p_offset is null or p_offset not between 0 and 2097152 then raise exception 'Invalid page'; end if;
  return dpg_agent_private.field_supply_plan(null,p_list,p_offset);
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
   return dpg_agent_private.field_supply_plan((p->>'query')::uuid,null,page_start);
 end if;
 return dpg_agent_private.cost_read(p,true);
end $$;
revoke all on function dpg_agent_private.read_cost_workspace(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function dpg_agent_private.read_cost_workspace(uuid,text,jsonb) to dpg_agent_metadata;
