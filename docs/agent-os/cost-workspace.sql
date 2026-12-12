-- Private pilot. A document is an immutable original; revisions and decisions are separate.
create table dpg_agent_private.cost_batches(
 id uuid primary key, uploader uuid not null references public.profiles, created_at timestamptz default now()
);
create table dpg_agent_private.cost_documents(
 id uuid primary key default gen_random_uuid(), batch_id uuid not null references dpg_agent_private.cost_batches,
 filename text not null, kind text not null check(kind in ('receipt','supplier_invoice','material_list','quote','credit','customer_invoice','subcontractor_bill','other')),
 project_id uuid references public.projects, original bytea not null check(octet_length(original) between 1 and 2097152),
 fingerprint text generated always as (encode(sha256(original),'hex')) stored unique,
 share_source boolean not null default false, created_at timestamptz default now()
);
create table dpg_agent_private.cost_reviews(
 id uuid primary key default gen_random_uuid(), document_id uuid not null references dpg_agent_private.cost_documents,
 revision int not null, proposal jsonb not null, actor uuid not null, execution uuid unique, created_at timestamptz default now(),
 decision text check(decision in ('approved','returned')), reviewer uuid, decided_at timestamptz, note text,
 unique(document_id,revision)
);
create table dpg_agent_private.cost_mappings(
 vendor_id uuid references public.vendors, sku text, observed_unit text, material_id uuid not null references public.materials,
 canonical_unit text not null, factor numeric not null check(factor>0), source_review uuid not null references dpg_agent_private.cost_reviews,
 primary key(vendor_id,sku,observed_unit)
);
create table dpg_agent_private.cost_aliases(
 alias text primary key, vendor_id uuid not null references public.vendors, source_review uuid not null references dpg_agent_private.cost_reviews
);
create table dpg_agent_private.cost_observations(
 review_id uuid references dpg_agent_private.cost_reviews, line_no int, vendor_id uuid not null references public.vendors,
 material_id uuid not null references public.materials, sku text not null, purchase_date date not null,
 unit text not null, quantity numeric not null check(quantity>0), amount numeric not null check(amount>0),
 primary key(review_id,line_no)
);
create table dpg_agent_private.cost_rate_reviews(
 snapshot text primary key, evidence jsonb not null, reviewer uuid not null, reviewed_at timestamptz default now()
);
do $$ declare t text; begin
 foreach t in array array['cost_batches','cost_documents','cost_reviews','cost_mappings','cost_aliases','cost_observations','cost_rate_reviews'] loop
  execute format('alter table dpg_agent_private.%I enable row level security',t);
  execute format('revoke all on dpg_agent_private.%I from public,anon,authenticated,dpg_agent_metadata',t);
 end loop;
end $$;

-- USD line cost, excluding document adjustments. Comparable vendor, SKU, material and canonical unit only.
create view dpg_agent_private.cost_benchmarks as
with grouped as (
 select vendor_id,material_id,sku,unit,count(distinct review_id) samples,
 min(purchase_date) oldest,max(purchase_date) latest,round(sum(amount)/sum(quantity),6) rate,
 round(min(amount/quantity),6) low,round(max(amount/quantity),6) high,
 jsonb_agg(jsonb_build_array(review_id,line_no) order by review_id,line_no) sources
 from dpg_agent_private.cost_observations
 where purchase_date between current_date-365 and current_date
 group by vendor_id,material_id,sku,unit
)
select encode(sha256(convert_to(to_jsonb(g)::text,'UTF8')),'hex') snapshot,g.*
from grouped g;
revoke all on dpg_agent_private.cost_benchmarks from public,anon,authenticated,dpg_agent_metadata;

create function dpg_agent_private.cost_read(p jsonb, agent boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare mode text:=p->>'mode'; skip int:=coalesce((p->>'offset')::int,0); term text:=lower(trim(coalesce(p->>'query','')));
 doc dpg_agent_private.cost_documents%rowtype; result jsonb; part bytea;
begin
 if skip not between 0 and 2097152 or length(term)>150 then raise exception 'Invalid search'; end if;
 if mode='source' then
  select * into doc from dpg_agent_private.cost_documents where id=(p->>'document_id')::uuid and (not agent or share_source);
  if not found then raise exception 'Source unavailable'; end if;
  if agent and lower(doc.filename) ~ '\.(txt|csv|tsv)$' then
   return jsonb_build_object('text',substr(convert_from(doc.original,'UTF8'),skip+1,12000),'characters',length(convert_from(doc.original,'UTF8')),'sha256',doc.fingerprint);
  end if;
  part:=substr(doc.original,skip+1,case when agent then 12288 else 2097152 end);
  return jsonb_build_object('base64',encode(part,'base64'),'bytes',octet_length(doc.original),'sha256',doc.fingerprint);
 elsif mode='queue' then
  select jsonb_agg(t) into result from (
   select d.id,d.batch_id,d.kind,d.filename,d.fingerprint,d.project_id,d.share_source,d.created_at,
    r.id review_id,coalesce(r.revision,0) revision,coalesce(r.decision,'pending') status,r.note,r.execution
   from dpg_agent_private.cost_documents d left join lateral
    (select * from dpg_agent_private.cost_reviews where document_id=d.id order by revision desc limit 1) r on true
   where strpos(lower(concat_ws(' ',d.id,d.filename,d.batch_id,d.kind,d.project_id,r.proposal->>'supplier',r.proposal->>'reference',r.decision)),term)>0
   order by d.created_at desc,d.id limit 20 offset skip
  ) t;
 elsif mode='review' then
  select jsonb_agg(t) into result from (
   select id,document_id,revision,proposal,execution,decision,note,created_at,decided_at
   from dpg_agent_private.cost_reviews where document_id=(p->>'document_id')::uuid or id=(p->>'document_id')::uuid
   order by revision desc limit 1 offset skip
  ) t;
 elsif mode='catalog' then
  select jsonb_agg(t) into result from (
   select * from (
    select 'vendor' kind,id,name,'' sku,'' unit from public.vendors where is_active
    union all select 'material',id,name,sku,default_unit_code from public.materials where is_active
    union all select 'project',id,name,project_code,'' from public.projects where project_code like 'DEMO-P-%'
    union all select 'alias',vendor_id,alias,'','' from dpg_agent_private.cost_aliases
   ) c where strpos(lower(concat_ws(' ',name,sku,id)),term)>0 order by kind,name,id limit 30 offset skip
  ) t;
 elsif mode='mappings' then
  select jsonb_agg(t) into result from (
   select a.*,v.name vendor,m.name material from dpg_agent_private.cost_mappings a
   join public.vendors v on v.id=a.vendor_id join public.materials m on m.id=a.material_id
   where strpos(lower(concat_ws(' ',a.vendor_id,a.sku,v.name,m.name)),term)>0
   order by a.vendor_id,a.sku,a.observed_unit limit 30 offset skip
  ) t;
 elsif mode='rates' then
  select jsonb_agg(t) into result from (
   select b.*,v.name vendor,m.name material,r.reviewed_at
   from dpg_agent_private.cost_benchmarks b join public.vendors v on v.id=b.vendor_id and v.is_active
   join public.materials m on m.id=b.material_id and m.is_active and m.default_unit_code=b.unit
   left join dpg_agent_private.cost_rate_reviews r using(snapshot)
   where strpos(lower(concat_ws(' ',b.vendor_id,b.material_id,b.sku,v.name,m.name)),term)>0
   order by b.latest desc,b.snapshot limit 15 offset skip
  ) t;
 elsif mode='lines' then
  select jsonb_agg(t) into result from (
   select d.id document_id,d.kind,d.project_id,r.id review_id,r.proposal->>'supplier' supplier,
    l.n,l.item,o.quantity normalized_quantity,o.unit,o.amount,o.purchase_date
   from dpg_agent_private.cost_reviews r join dpg_agent_private.cost_documents d on d.id=r.document_id
   cross join lateral jsonb_array_elements(r.proposal->'lines') with ordinality l(item,n)
   left join dpg_agent_private.cost_observations o on o.review_id=r.id and o.line_no=l.n
   where r.decision='approved' and strpos(lower(concat_ws(' ',d.project_id,d.kind,l.item::text,r.proposal->>'supplier')),term)>0
   order by d.id,l.n limit 30 offset skip
  ) t;
 else raise exception 'Unknown workspace view'; end if;
 return coalesce(result,'[]'::jsonb);
end $$;
revoke all on function dpg_agent_private.cost_read(jsonb,boolean) from public,anon,authenticated,dpg_agent_metadata;

create function dpg_agent_private.read_cost_workspace(p_key uuid,p_digest text,p jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if dpg_agent_private.rehearsal_actor(p_key,p_digest,array['materials.read','finance.read','projects.read','estimating.read']) is null then return null; end if;
 return dpg_agent_private.cost_read(p,true);
end $$;
revoke all on function dpg_agent_private.read_cost_workspace(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function dpg_agent_private.read_cost_workspace(uuid,text,jsonb) to dpg_agent_metadata;

create function dpg_agent_private.propose_cost_mapping(p_key uuid,p_digest text,p_execution uuid,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid; conn uuid; req text:=p->>'request_id'; prior dpg_agent_private.rehearsal_command_receipts%rowtype;
 doc uuid; rev int; payload jsonb; rid uuid;
begin
 actor_id:=dpg_agent_private.rehearsal_actor(p_key,p_digest,array['materials.read','finance.read','projects.read','estimating.read','estimating.draft']);
 if actor_id is null then return null; end if;
 select connection_id into conn from dpg_agent_private.credentials where id=p_key;
 if not exists(select 1 from dpg_agent_private.execution_events where execution_id=p_execution and connection_id=conn
  and employee_id=actor_id and phase='started' and operation='propose_cost_mapping') then raise exception 'Missing execution audit'; end if;
 if coalesce(req,'') !~ '^[a-zA-Z0-9_-]{8,100}$' or octet_length(p::text)>64000 then raise exception 'Invalid request'; end if;
 perform pg_advisory_xact_lock(hashtextextended(conn::text||':'||req,0));
 select * into prior from dpg_agent_private.rehearsal_command_receipts where connection_id=conn and request_id=req;
 if found then
  if prior.operation<>'propose_cost_mapping' or prior.input<>p then raise exception 'Request already used'; end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 select id into doc from dpg_agent_private.cost_documents where id=(p->>'document_id')::uuid for update;
 if not found then raise exception 'Unknown document'; end if;
 select coalesce(max(revision),0) into rev from dpg_agent_private.cost_reviews where document_id=doc;
 if rev is distinct from (p->>'revision')::int or exists(select 1 from dpg_agent_private.cost_reviews where document_id=doc and decision is distinct from 'returned')
 then raise exception 'Review changed or awaiting decision'; end if;
 if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') not between 1 and 100 then raise exception 'Missing lines'; end if;
 insert into dpg_agent_private.cost_reviews(document_id,revision,proposal,actor,execution)
 values(doc,rev+1,p,actor_id,p_execution) returning id into rid;
 payload:=jsonb_build_object('review_id',rid,'status','pending','revision',rev+1);
 insert into dpg_agent_private.rehearsal_command_receipts(connection_id,request_id,execution_id,employee_id,operation,input,result)
 values(conn,req,p_execution,actor_id,'propose_cost_mapping',p,payload);
 return payload;
end $$;
revoke all on function dpg_agent_private.propose_cost_mapping(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function dpg_agent_private.propose_cost_mapping(uuid,text,uuid,jsonb) to dpg_agent_metadata;

create function public.cost_workspace(action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); batch uuid; doc dpg_agent_private.cost_documents%rowtype; raw bytea;
 r dpg_agent_private.cost_reviews%rowtype; x jsonb; l jsonb; vid uuid; mid uuid; u text; canon text;
 code text; supplier_name text; factor_value numeric; qty numeric; price numeric; subtotal numeric:=0;
 idx int:=0; purchase boolean; snapshot_data jsonb; purchase_day date; ref text;
begin
 if actor_id is null or not coalesce(public.is_admin(),false) then raise exception 'Active administrator required'; end if;
 if action='read' then return dpg_agent_private.cost_read(p,false); end if;
 if action='upload' then
  batch:=(p->>'batch_id')::uuid;
  if coalesce(p->>'filename','') !~* '^[^/[:cntrl:]]{1,180}[.](pdf|png|jpe?g|csv|tsv|txt|xlsx)$'
   or length(p->>'base64')>2800000 then raise exception 'Unsupported file'; end if;
  if nullif(p->>'project_id','') is not null and not exists(select 1 from public.projects where id=(p->>'project_id')::uuid and project_code like 'DEMO-P-%')
   then raise exception 'Pilot requires a DEMO project'; end if;
  if p->>'kind'='material_list' and nullif(p->>'project_id','') is null then raise exception 'Project required'; end if;
  raw:=decode(p->>'base64','base64');
  perform pg_advisory_xact_lock(hashtextextended(encode(sha256(raw),'hex'),1));
  select * into doc from dpg_agent_private.cost_documents where fingerprint=encode(sha256(raw),'hex');
  if found then return jsonb_build_object('duplicate',true,'id',doc.id); end if;
  insert into dpg_agent_private.cost_batches(id,uploader) values(batch,actor_id) on conflict do nothing;
  if not exists(select 1 from dpg_agent_private.cost_batches where id=batch and uploader=actor_id) then raise exception 'Invalid batch'; end if;
  insert into dpg_agent_private.cost_documents(batch_id,kind,filename,original,project_id,share_source)
  values(batch,p->>'kind',p->>'filename',raw,nullif(p->>'project_id','')::uuid,coalesce((p->>'share_source')::boolean,false))
  returning * into doc;
  return jsonb_build_object('id',doc.id,'sha256',doc.fingerprint,'batch_id',batch);
 end if;
 if not public.is_owner() then raise exception 'Active owner approval required'; end if;
 perform pg_advisory_xact_lock(hashtextextended('cost-review',0));
 if action='approve_rate' then
  select to_jsonb(b) into snapshot_data from dpg_agent_private.cost_benchmarks b
  join public.materials m on m.id=b.material_id and m.is_active and m.default_unit_code=b.unit
  join public.vendors v on v.id=b.vendor_id and v.is_active
  where b.snapshot=p->>'snapshot' and b.samples>=2 and b.rate>0;
  if not found then raise exception 'Refresh evidence or obtain two distinct purchases'; end if;
  insert into dpg_agent_private.cost_rate_reviews(snapshot,evidence,reviewer) values(p->>'snapshot',snapshot_data,actor_id) on conflict do nothing;
  return jsonb_build_object('approved_snapshot',p->>'snapshot');
 end if;
 select * into r from dpg_agent_private.cost_reviews where id=(p->>'review_id')::uuid and decision is null for update;
 if not found then raise exception 'Review changed'; end if;
 select * into doc from dpg_agent_private.cost_documents where id=r.document_id;
 if action='return' and length(trim(p->>'note')) between 1 and 500 then
  update dpg_agent_private.cost_reviews set decision='returned',note=p->>'note',reviewer=actor_id,decided_at=now() where id=r.id;
  return jsonb_build_object('returned',r.id);
 end if;
 if action is distinct from 'approve_mapping' then raise exception 'Choose a decision and include a reason for returns'; end if;
 x:=r.proposal; vid:=(x->>'vendor_id')::uuid; supplier_name:=lower(trim(x->>'supplier')); ref:=lower(trim(x->>'reference'));
 purchase:=doc.kind in ('receipt','supplier_invoice');
 if not exists(select 1 from public.vendors where id=vid and is_active) or coalesce(supplier_name,'')='' or coalesce(ref,'')=''
 then raise exception 'Verify supplier and reference'; end if;
 insert into dpg_agent_private.cost_aliases values(supplier_name,vid,r.id) on conflict do nothing;
 if not exists(select 1 from dpg_agent_private.cost_aliases where alias=supplier_name and vendor_id=vid) then raise exception 'Supplier identity conflict'; end if;
 if purchase then
  purchase_day:=(x->>'date')::date;
  if purchase_day is null or not isfinite(purchase_day) or purchase_day>current_date or x->>'currency' is distinct from 'USD'
   or coalesce(x->>'total','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' or coalesce(x->>'adjustment','') !~ '^-?[0-9]{1,12}([.][0-9]{1,2})?$'
   or (x->>'total')::numeric<=0 then raise exception 'Check purchase date, USD total and explicit adjustments'; end if;
  if exists(select 1 from dpg_agent_private.cost_reviews a join dpg_agent_private.cost_documents b on b.id=a.document_id
   where a.decision='approved' and b.kind in ('receipt','supplier_invoice') and (a.proposal->>'vendor_id')::uuid=vid
   and (lower(trim(a.proposal->>'reference'))=ref or ((a.proposal->>'date')::date=purchase_day and (a.proposal->>'total')::numeric=(x->>'total')::numeric)))
  then raise exception 'Possible duplicate supplier purchase'; end if;
 end if;
 for l in select value from jsonb_array_elements(x->'lines') loop
  idx:=idx+1; mid:=(l->>'material_id')::uuid; u:=upper(trim(l->>'unit')); code:=trim(l->>'sku');
  select default_unit_code into canon from public.materials where id=mid and is_active;
  if not found or canon is distinct from l->>'canonical_unit' or coalesce(code,'')='' or coalesce(u,'')=''
   or coalesce(trim(l->>'locator'),'')='' or coalesce(trim(l->>'description'),'')=''
   or coalesce(l->>'factor','') !~ '^[0-9]{1,9}([.][0-9]{1,6})?$' or coalesce(l->>'quantity','') !~ '^[0-9]{1,9}([.][0-9]{1,6})?$'
   then raise exception 'Check line %, SKU, catalog unit, quantity and source locator',idx; end if;
  factor_value:=(l->>'factor')::numeric; qty:=(l->>'quantity')::numeric;
  if qty<=0 or factor_value<=0 or (u=upper(canon) and factor_value<>1) or (u<>upper(canon) and coalesce(trim(l->>'conversion_basis'),'')='')
   then raise exception 'Verify conversion on line %',idx; end if;
  insert into dpg_agent_private.cost_mappings values(vid,code,u,mid,canon,factor_value,r.id) on conflict do nothing;
  if not exists(select 1 from dpg_agent_private.cost_mappings a where a.vendor_id=vid and a.sku=code and a.observed_unit=u
   and a.material_id=mid and a.canonical_unit=canon and a.factor=factor_value) then raise exception 'SKU or conversion conflict on line %',idx; end if;
  if purchase then
   if coalesce(l->>'amount','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' then raise exception 'Missing line cost'; end if;
   price:=(l->>'amount')::numeric;
   if coalesce(l->>'unit_price','')<>'' and (coalesce(l->>'unit_price','') !~ '^[0-9]{1,12}([.][0-9]{1,6})?$' or round((l->>'unit_price')::numeric*qty,2)<>price)
    then raise exception 'Printed price mismatch on line %',idx; end if;
   subtotal:=subtotal+price;
   insert into dpg_agent_private.cost_observations values(r.id,idx,vid,mid,code,purchase_day,canon,qty*factor_value,price);
  end if;
 end loop;
 if purchase and subtotal+(x->>'adjustment')::numeric<>(x->>'total')::numeric then raise exception 'Purchase totals do not reconcile'; end if;
 update dpg_agent_private.cost_reviews set decision='approved',reviewer=actor_id,decided_at=now() where id=r.id;
 return jsonb_build_object('approved',r.id,'observations',case when purchase then idx else 0 end);
end $$;
revoke all on function public.cost_workspace(text,jsonb) from public,anon;
grant execute on function public.cost_workspace(text,jsonb) to authenticated;
