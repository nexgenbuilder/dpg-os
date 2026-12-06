import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {calculateRevisionEdit} from "./revision-edit-calculation";
import { prepareEstimateBundle } from "./estimate-bundle-persistence";
import { calcEstimate } from "../estimating/calc";
import { buildEstimateInput } from "../estimating/input";

const key="11111111-1111-4111-8111-111111111111";
const actor="22222222-2222-4222-8222-222222222222";
const connection="33333333-3333-4333-8333-333333333333";
const opportunity="44444444-4444-4444-8444-444444444444";
const execution="55555555-5555-4555-8555-555555555555";
const retry="66666666-6666-4666-8666-666666666666";
const nonDemo="77777777-7777-4777-8777-777777777777";
const readSQL=(name:string)=>readFileSync(new URL("../../../docs/agent-os/"+name,import.meta.url),"utf8");
// Minimal synthetic contract; actual production triggers/roles/concurrency require native integration.
const fixture=`
CREATE SCHEMA dpg_agent_private;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE dpg_agent_metadata;
CREATE TABLE dpg_agent_private.credentials(id uuid PRIMARY KEY,connection_id uuid);
CREATE TABLE dpg_agent_private.fixture_grants(id uuid PRIMARY KEY,actor uuid,digest text,scopes text[]);
CREATE TABLE dpg_agent_private.execution_events(execution_id uuid,connection_id uuid,employee_id uuid,operation text,phase text);
CREATE TABLE dpg_agent_private.rehearsal_command_receipts(connection_id uuid,request_id text,execution_id uuid,employee_id uuid,operation text,input jsonb,result jsonb,PRIMARY KEY(connection_id,request_id));
CREATE FUNCTION dpg_agent_private.rehearsal_actor(p_key uuid,p_digest text,p_scopes text[]) RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT actor FROM dpg_agent_private.fixture_grants WHERE id=p_key AND digest=p_digest AND scopes @> p_scopes
$$;
CREATE TABLE public.opportunities(id uuid PRIMARY KEY,opportunity_code text,stage text,contact_id uuid,property_id uuid);
CREATE TABLE public.measurement_units(code text PRIMARY KEY,is_active boolean);
CREATE TABLE public.estimates(id uuid PRIMARY KEY,estimate_code text UNIQUE,name text,opportunity_id uuid REFERENCES public.opportunities(id),contact_id uuid,property_id uuid,description text,created_by uuid,is_archived boolean DEFAULT false);
CREATE TABLE public.estimate_versions(id uuid PRIMARY KEY,estimate_id uuid REFERENCES public.estimates(id),version_number int,status text CHECK(status='DRAFT'),selling_price numeric,projected_cost numeric,projected_profit numeric,projected_margin numeric,projected_markup numeric,notes text,created_by uuid,source_version_id uuid,revision_reason text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),locked_at timestamptz,approved_at timestamptz,approved_by uuid,accepted_at timestamptz,sent_at timestamptz,proposal_branding jsonb,UNIQUE(estimate_id,version_number));
CREATE TABLE public.estimate_scopes(id uuid PRIMARY KEY,version_id uuid REFERENCES public.estimate_versions(id),name text,quantity numeric,unit_code text REFERENCES public.measurement_units(code),execution_method text,commercial_class text,is_selected boolean,sort_order int,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE public.estimate_cost_lines(id uuid PRIMARY KEY,scope_id uuid REFERENCES public.estimate_scopes(id),line_type text,responsibility text,description text,quantity numeric,unit_code text REFERENCES public.measurement_units(code),unit_cost numeric,waste_factor numeric,burden_factor numeric,crew_size numeric,duration numeric,allowance_amount numeric,basis text CHECK(basis IN ('VERIFIED','ESTIMATED','ASSUMPTION')),basis_source_ref text,sort_order int,markup_percent numeric DEFAULT 0,selected_actual_cost numeric,material_id uuid,vendor_id uuid,labor_class_id uuid,subcontractor_id uuid,rate_snapshot jsonb,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
CREATE TABLE public.estimate_factor_applications(id uuid PRIMARY KEY,version_id uuid REFERENCES public.estimate_versions(id),scope_id uuid REFERENCES public.estimate_scopes(id),cost_line_id uuid REFERENCES public.estimate_cost_lines(id),name text,factor_type text,value numeric,calculation_mode text,applies_to text,sort_order int,created_at timestamptz DEFAULT now(),CHECK(factor_type<>'UNIT_BASED' OR scope_id IS NOT NULL OR cost_line_id IS NOT NULL));
CREATE TABLE public.estimate_open_questions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),version_id uuid NOT NULL REFERENCES public.estimate_versions(id) ON DELETE CASCADE,
 scope_id uuid REFERENCES public.estimate_scopes(id) ON DELETE SET NULL,question text NOT NULL CHECK(char_length(question) BETWEEN 1 AND 500),
 answer text CHECK(answer IS NULL OR char_length(answer)<=2000),status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','ANSWERED','DISMISSED')),
 blocks_pricing boolean NOT NULL DEFAULT false,source text NOT NULL DEFAULT 'PERSON' CHECK(source IN ('PERSON','AI')),
 created_by uuid,answered_by uuid,answered_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.audit_events(actor_id uuid,action text,record_type text,record_id uuid,record_label text,previous_value text,new_value text);
CREATE TABLE public.materials(id uuid PRIMARY KEY,name text,sku text,is_active boolean);
CREATE TABLE public.vendors(id uuid PRIMARY KEY,name text,is_active boolean);
CREATE TABLE public.vendor_material_rates(id uuid PRIMARY KEY,material_id uuid,vendor_id uuid,unit_code text,cost_per_unit numeric,effective_date date,expiration_date date,is_current boolean);
CREATE TABLE public.labor_classes(id uuid PRIMARY KEY,name text,is_active boolean);
CREATE TABLE public.labor_rates(id uuid PRIMARY KEY,labor_class_id uuid,unit_code text,rate numeric,burden_factor numeric,cost_method text,effective_date date,expiration_date date,is_current boolean);
CREATE TABLE public.subcontractors(id uuid PRIMARY KEY,name text,status text);
CREATE TABLE public.subcontractor_rates(id uuid PRIMARY KEY,subcontractor_id uuid,trade text,unit_code text,rate numeric,effective_date date,is_current boolean);
INSERT INTO public.measurement_units VALUES ('SQFT',true),('HOUR',true),('EA',true),('RETIRED',false);
INSERT INTO public.opportunities VALUES ('${opportunity}','DEMO-O-1','OPEN',NULL,NULL),('${nonDemo}','LIVE-O-1','OPEN',NULL,NULL);
INSERT INTO dpg_agent_private.credentials VALUES ('${key}','${connection}');
INSERT INTO dpg_agent_private.fixture_grants VALUES ('${key}','${actor}','fixture-digest',ARRAY['estimating.draft','estimating.read','finance.read','crm.read','materials.read']);
INSERT INTO dpg_agent_private.execution_events VALUES ('${execution}','${connection}','${actor}','create_estimate_bundle','started'),('${retry}','${connection}','${actor}','create_estimate_bundle','started');
INSERT INTO public.materials VALUES ('10000000-0000-4000-8000-000000000001','Pavers','PAV-1',true);
INSERT INTO public.vendors VALUES ('20000000-0000-4000-8000-000000000001','Supplier',true),('20000000-0000-4000-8000-000000000002','Inactive',false);
INSERT INTO public.vendor_material_rates VALUES
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','SQFT',12,current_date-1,null,true),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','SQFT',9,current_date-3,current_date-1,true),
 ('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','EA',4,current_date-1,null,true),
 ('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','SQFT',5,current_date-1,null,true),
 ('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','SQFT',7,current_date+1,null,true),
 ('30000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','SQFT',6,current_date-1,null,false);
INSERT INTO public.labor_classes VALUES ('40000000-0000-4000-8000-000000000001','Crew',true);
INSERT INTO public.labor_rates VALUES ('50000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','HOUR',25,.2,'HOURLY',current_date-1,null,true);
INSERT INTO public.subcontractors VALUES ('60000000-0000-4000-8000-000000000001','Masonry Co','ACTIVE');
INSERT INTO public.subcontractor_rates VALUES ('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Masonry','SQFT',18,current_date-1,true);
`;
const factor=(name:string,value:number)=>({name,factor_type:"FLAT" as const,value,calculation_mode:"ADDITIVE" as const});
const line={line_type:"MATERIAL" as const,responsibility:"DPG" as const,description:"Pavers",quantity:100,unit_code:"SQFT",unit_cost:10,waste_factor:.1,burden_factor:0,crew_size:1,duration:1,allowance_amount:null,basis:"ESTIMATED" as const,source_ref:"Fixture quote",factors:[factor("Handling",50)]};
const scope={name:"Patio",quantity:100,unit_code:"SQFT",execution_method:"SELF_PERFORM" as const,commercial_class:"BASE" as const,selection:"INCLUDED" as const,lines:[line],factors:[factor("Access",100)]};
const input={opportunity_id:opportunity,request_id:"fixture-estimate-001",name:"Patio",rate_selections:[],bundle:{scopes:[scope,{...scope,name:"Unselected option",commercial_class:"OPTIONAL" as const,selection:"NOT_INCLUDED" as const,lines:[{...line,unit_cost:null,basis:"UNKNOWN" as const}]}],project_factors:[factor("Mobilization",250)],selling_price:2500,targets:{materials:33.33,labor:33.33,profit:33.33}}};
describe("Estimate transaction and catalog SQL — disposable database",()=>{
 let db:PGlite;
 beforeEach(async()=>{db=new PGlite();await db.exec(fixture);await db.exec(readSQL("find-estimate-rates.sql"));await db.exec(readSQL("estimate-bundle-workflow.sql"));await db.exec(readSQL("estimate-revision-workflow.sql"));await db.exec(readSQL("estimate-revision-edits.sql"));},30000);
 afterEach(async()=>{await db?.close();});
 const payload=async(sql:string,args:unknown[])=> (await db.query<{payload:any}>(sql,args)).rows[0]?.payload;
 const save=async(value:unknown=input,call=execution,digest="fixture-digest",totals=prepareEstimateBundle(input).totals)=>payload("select dpg_agent_private.create_estimate_bundle($1::uuid,$2,$3::uuid,$4::jsonb,$5::jsonb) as payload",[key,digest,call,JSON.stringify(value),JSON.stringify(totals)]);
 const lookup=async(requests:unknown,digest="fixture-digest")=>payload("select dpg_agent_private.find_estimate_rates($1::uuid,$2,$3::jsonb) as payload",[key,digest,JSON.stringify(requests)]);
 const count=async()=> (await db.query<{n:number}>("select count(*)::int as n from public.estimates")).rows[0]?.n;
 it("finds current exact-unit rates across three categories and omits expired/future/inactive/superseded rates",async()=>{
  const r=await lookup([{kind:"MATERIAL",query:"PAV-1",unit_code:"SQFT"},{kind:"LABOR",query:"Crew",unit_code:"HOUR"},{kind:"SUBCONTRACT",query:"Masonry",unit_code:"SQFT"},{kind:"MATERIAL",query:"Pavers",unit_code:"HOUR"}]);
  expect(r.requests.map((x:any)=>x.candidates.length)).toEqual([1,1,1,0]);
  expect(r.requests[0].candidates[0]).toMatchObject({rate_id:"30000000-0000-4000-8000-000000000001",rate:12});
  expect(r.requests[1].candidates[0]).toMatchObject({rate:25,burden_factor:.2,cost_method:"HOURLY"});
  expect(r.requests[3].status).toBe("not_found");
 },30000);
 it("persists and recalculates exactly the same totals through the portal engine, including factors and optional scopes",async()=>{
  const result=await save();expect(result).toMatchObject({status:"DRAFT",pricing_status:"PROVISIONAL",scope_count:2,line_count:2,verified:false,approved:false,sent:false});
  const prepared=prepareEstimateBundle(input);expect(prepared.totals.projected_cost).toBe(1500);
  const scopes=(await db.query<any>("select * from public.estimate_scopes order by sort_order")).rows;
  const lines=(await db.query<any>("select * from public.estimate_cost_lines order by sort_order")).rows;
  const factors=(await db.query<any>("select * from public.estimate_factor_applications order by sort_order")).rows;
  const recomputed=calcEstimate(buildEstimateInput(scopes,lines,factors,2500));
  expect(recomputed.projectedCost).toBe(prepared.totals.projected_cost);
  expect(recomputed.projectedProfit).toBe(prepared.totals.projected_profit);
  expect(scopes[1].is_selected).toBe(false);expect(lines.some(l=>l.basis===null)).toBe(true);
  expect(await save(input,retry)).toMatchObject({id:result.id,replayed:true});
  await expect(save({...input,name:"Changed"},retry)).rejects.toThrow(/different input/);
  expect(await count()).toBe(1);
 },30000);
 it("rolls back all records and receipts if the second scope contains an invalid unit",async()=>{
  const value={...input,bundle:{...input.bundle,scopes:[scope,{...scope,name:"Invalid",unit_code:"RETIRED"}]}};
  await expect(save(value)).rejects.toThrow(/Invalid scope or unit/);
  for(const table of ["public.estimates","public.estimate_versions","public.estimate_scopes","public.estimate_cost_lines","public.estimate_factor_applications","dpg_agent_private.rehearsal_command_receipts"]){
   expect((await db.query<{n:number}>("select count(*)::int as n from "+table)).rows[0]?.n).toBe(0);
  }
 },30000);
 it("denies missing audit, non-demo records, invalid key and missing scopes",async()=>{
  expect(await save(input,execution,"wrong")).toBeNull();
  await expect(save(input,"88888888-8888-4888-8888-888888888888")).rejects.toThrow(/Missing execution audit/);
  await expect(save({...input,opportunity_id:nonDemo})).rejects.toThrow(/open rehearsal opportunity/);
  await db.exec("update dpg_agent_private.fixture_grants set scopes=ARRAY['estimating.read','finance.read','crm.read']");
  expect(await save()).toBeNull();expect(await lookup([{kind:"MATERIAL",query:"Pavers",unit_code:"SQFT"}])).toBeNull();
  expect(await count()).toBe(0);
 },30000);
 it("validates explicit current catalog evidence, saves snapshot and rejects changed pricing without duplicate writes",async()=>{
  const selection={scope_index:0,line_index:0,kind:"MATERIAL" as const,rate_id:"30000000-0000-4000-8000-000000000001",entity_id:"10000000-0000-4000-8000-000000000001"};
  const value={...input,rate_selections:[selection],bundle:{...input.bundle,scopes:[{...scope,lines:[{...line,unit_cost:12}]}]}};
  const totals=prepareEstimateBundle(value).totals;
  const result=await save(value,execution,"fixture-digest",totals);
  expect(result).toMatchObject({catalog_verified_line_count:1,pricing_status:"CATALOG_LINKED_DRAFT",verified:false,approved:false});
  const row=(await db.query<any>("select basis,material_id,vendor_id,rate_snapshot from public.estimate_cost_lines")).rows[0];
  expect(row).toMatchObject({basis:"VERIFIED",material_id:selection.entity_id,rate_snapshot:{vendor_rate_id:selection.rate_id,cost_per_unit:12}});
  await db.exec("update public.vendor_material_rates set cost_per_unit=13 where id='30000000-0000-4000-8000-000000000001'");
  expect(await save(value,retry,"fixture-digest",totals)).toMatchObject({id:result.id,replayed:true});
  await expect(save({...value,request_id:"fixture-estimate-002"},retry,"fixture-digest",totals)).rejects.toThrow(/Catalog rate unavailable or changed/);
  expect(await count()).toBe(1);
 },30000);
 it("rejects wrong entity, expired rate and incorrect labor burden",async()=>{
  const selection={scope_index:0,line_index:0,kind:"MATERIAL" as const,rate_id:"30000000-0000-4000-8000-000000000001",entity_id:"10000000-0000-4000-8000-000000000001"};
  const value={...input,rate_selections:[selection],bundle:{...input.bundle,scopes:[{...scope,lines:[{...line,unit_cost:12}]}]}};
  await expect(save({...value,rate_selections:[{...selection,entity_id:nonDemo}]},execution,"fixture-digest",prepareEstimateBundle(value).totals)).rejects.toThrow(/Catalog rate unavailable or changed/);
  await expect(save({...value,rate_selections:[{...selection,rate_id:"30000000-0000-4000-8000-000000000002"}]},execution,"fixture-digest",prepareEstimateBundle(value).totals)).rejects.toThrow(/Catalog rate unavailable or changed/);
  const labor={...value,rate_selections:[{...selection,kind:"LABOR" as const,rate_id:"50000000-0000-4000-8000-000000000001",entity_id:"40000000-0000-4000-8000-000000000001"}],bundle:{...value.bundle,scopes:[{...scope,lines:[{...line,line_type:"LABOR" as const,unit_code:"HOUR",unit_cost:25,burden_factor:.1}]}]}};
  await expect(save(labor,execution,"fixture-digest",prepareEstimateBundle(labor).totals)).rejects.toThrow(/Catalog rate unavailable or changed/);
  expect(await count()).toBe(0);
 },30000);
 it("creates a new draft revision, remaps children, retains evidence, and replays the receipt",async()=>{
  const selection={scope_index:0,line_index:0,kind:"MATERIAL" as const,rate_id:"30000000-0000-4000-8000-000000000001",entity_id:"10000000-0000-4000-8000-000000000001"};
  const linked={...input,rate_selections:[selection],bundle:{...input.bundle,scopes:[{...scope,lines:[{...line,unit_cost:12}]},input.bundle.scopes[1]!]}};
  const original=await save(linked,execution,"fixture-digest",prepareEstimateBundle(linked).totals);
  const source=original.version_id;
  await db.query("update public.estimate_versions set proposal_branding=$1::jsonb where id=$2::uuid",['{"company_name":"Frozen"}',source]);
  const ctx=await payload("select dpg_agent_private.read_estimate_revision_context($1::uuid,$2,$3::uuid) as payload",[key,"fixture-digest",source]);
  expect(ctx.scopes).toHaveLength(2);
  const call="88888888-8888-4888-8888-888888888888";
  await db.query("insert into dpg_agent_private.execution_events values ($1::uuid,$2::uuid,$3::uuid,'create_estimate_revision','started')",[call,connection,actor]);
  const args={source_version_id:source,source_fingerprint:ctx.source_fingerprint,revision_reason:"Revised layout",request_id:"fixture-revision-1"};
  const revise=(value:unknown=args)=>payload("select dpg_agent_private.create_estimate_revision($1::uuid,$2,$3::uuid,$4::jsonb) as payload",[key,"fixture-digest",call,JSON.stringify(value)]);
  const result=await revise();
  expect(result).toMatchObject({source_version_id:source,version_number:2,status:"DRAFT",pricing_status:"COPIED_NOT_REVALIDATED",approved:false,sent:false,scope_count:2,line_count:2});
  expect(result.version_id).not.toBe(source);
  const versions=(await db.query<any>("select id,source_version_id,version_number,proposal_branding from public.estimate_versions order by version_number")).rows;
  expect(versions[0].proposal_branding).toEqual({company_name:"Frozen"});
  expect(versions[1]).toMatchObject({source_version_id:source,proposal_branding:null});
  const cloned=await payload("select dpg_agent_private.read_estimate_revision_context($1::uuid,$2,$3::uuid) as payload",[key,"fixture-digest",result.version_id]);
  const oldCost=calcEstimate(buildEstimateInput(ctx.scopes,ctx.lines,ctx.factors,Number(ctx.version.selling_price)));
  const newCost=calcEstimate(buildEstimateInput(cloned.scopes,cloned.lines,cloned.factors,Number(cloned.version.selling_price)));
  expect(newCost.projectedCost).toBe(oldCost.projectedCost);
  const sourceEvidence=ctx.lines.find((l:any)=>l.basis==="VERIFIED");
  expect(sourceEvidence.rate_snapshot).toMatchObject({vendor_rate_id:selection.rate_id,cost_per_unit:12});
  expect(cloned.lines.find((l:any)=>l.basis==="VERIFIED")).toMatchObject({material_id:selection.entity_id,rate_snapshot:sourceEvidence.rate_snapshot,basis_source_ref:sourceEvidence.basis_source_ref});
  expect(cloned.lines.every((l:any)=>cloned.scopes.some((s:any)=>s.id===l.scope_id))).toBe(true);
  expect(cloned.factors.every((f:any)=>!f.cost_line_id||cloned.lines.some((l:any)=>l.id===f.cost_line_id))).toBe(true);
  expect(await revise()).toMatchObject({version_id:result.version_id,replayed:true});
  await expect(revise({...args,revision_reason:"different"})).rejects.toThrow(/different input/);
  await expect(revise({...args,request_id:"fixture-revision-2"})).rejects.toThrow(/latest estimate version/);
  expect(await count()).toBe(1);
 },30000);
 it("rejects a source changed after review, missing audit and missing draft permission",async()=>{
  const original=await save();
  const source=original.version_id;
  const ctx=await payload("select dpg_agent_private.read_estimate_revision_context($1::uuid,$2,$3::uuid) as payload",[key,"fixture-digest",source]);
  const call="88888888-8888-4888-8888-888888888888";
  const args={source_version_id:source,source_fingerprint:ctx.source_fingerprint,revision_reason:"Update costs",request_id:"fixture-revision-3"};
  const revise=()=>payload("select dpg_agent_private.create_estimate_revision($1::uuid,$2,$3::uuid,$4::jsonb) as payload",[key,"fixture-digest",call,JSON.stringify(args)]);
  await expect(revise()).rejects.toThrow(/Missing execution audit/);
  await db.query("insert into dpg_agent_private.execution_events values ($1::uuid,$2::uuid,$3::uuid,'create_estimate_revision','started')",[call,connection,actor]);
  await db.query("update public.estimate_cost_lines set unit_cost=99 where scope_id in (select id from public.estimate_scopes where version_id=$1::uuid)",[source]);
  await expect(revise()).rejects.toThrow(/Source estimate changed/);
  await db.exec("update dpg_agent_private.fixture_grants set scopes=ARRAY['estimating.read','finance.read','materials.read','crm.read']");
  expect(await revise()).toBeNull();
  expect((await db.query<{n:number}>("select count(*)::int as n from public.estimate_versions")).rows[0]?.n).toBe(1);
 },30000);
 it("applies explicit reviewed catalog replacement and quantity edits atomically, rejects price drift, preserves original and replays",async()=>{
  const original=await save();
  const context=async(id:string)=>payload("select dpg_agent_private.read_estimate_revision_context($1::uuid,$2,$3::uuid) as payload",[key,"fixture-digest",id]);
  const ctx=await context(original.version_id);
  const revisionCall="88888888-8888-4888-8888-888888888888",editCall="99999999-9999-4999-8999-999999999999";
  for(const [id,op] of [[revisionCall,"create_estimate_revision"],[editCall,"apply_estimate_revision_edits"]])await db.query("insert into dpg_agent_private.execution_events values ($1::uuid,$2::uuid,$3::uuid,$4,'started')",[id,connection,actor,op]);
  const rev=await payload("select dpg_agent_private.create_estimate_revision($1::uuid,$2,$3::uuid,$4::jsonb) as payload",[key,"fixture-digest",revisionCall,JSON.stringify({source_version_id:original.version_id,source_fingerprint:ctx.source_fingerprint,revision_reason:"Upgrade",request_id:"fixture-revision-edit"})]);
  const source=await context(rev.version_id);
  const selected=source.scopes.find((s:any)=>s.commercial_class==="BASE");
  const l=source.lines.find((l:any)=>l.scope_id===selected.id);
  const edit={source_version_id:rev.version_id,source_fingerprint:source.source_fingerprint,revision_reason:"Upgrade",changes:[{kind:"line_quantity" as const,record_id:l.id,value:120}],catalog_replacements:[{line_id:l.id,kind:"MATERIAL" as const,rate_id:"30000000-0000-4000-8000-000000000001",entity_id:"10000000-0000-4000-8000-000000000001",expected_unit_cost:12,expected_burden_factor:null,description:"Catalog pavers"}],price_mode:"TARGET_MARGIN" as const,price_value:33.33};
  const plan=calculateRevisionEdit(source,edit);expect(plan.after).not.toBeNull();
  const command={...edit,request_id:"fixture-edit-001"};
  const apply=()=>payload("select dpg_agent_private.apply_estimate_revision_edits($1::uuid,$2,$3::uuid,$4::jsonb,$5::jsonb) as payload",[key,"fixture-digest",editCall,JSON.stringify(command),JSON.stringify(plan.after)]);
  await db.exec("update public.vendor_material_rates set cost_per_unit=13 where id='30000000-0000-4000-8000-000000000001'");
  await expect(apply()).rejects.toThrow(/Catalog rate unavailable or changed/);
  expect((await context(rev.version_id)).source_fingerprint).toBe(source.source_fingerprint);
  await db.exec("update public.vendor_material_rates set cost_per_unit=12 where id='30000000-0000-4000-8000-000000000001'");
  const result=await apply();expect(result).toMatchObject({status:"DRAFT",catalog_verified_line_count:1,totals:plan.after,approved:false});
  const current=await context(rev.version_id);
  expect(current.lines.find((x:any)=>x.id===l.id)).toMatchObject({quantity:120,unit_cost:12,basis:"VERIFIED",description:"Catalog pavers",rate_snapshot:{cost_per_unit:12}});
  const recalculated=calcEstimate(buildEstimateInput(current.scopes,current.lines,current.factors,Number(current.version.selling_price)));
  expect(recalculated.projectedCost).toBe(plan.after!.projected_cost);
  const pre=await payload("select dpg_agent_private.prepare_estimate_revision_edit($1::uuid,$2,$3::uuid,$4::jsonb) as payload",[key,"fixture-digest",editCall,JSON.stringify(command)]);
  expect(pre.receipt).toMatchObject({replayed:true,version_id:rev.version_id});
  expect(await apply()).toMatchObject({replayed:true,version_id:rev.version_id});
  expect(Number((await db.query<any>("select unit_cost from public.estimate_cost_lines l join public.estimate_scopes s on s.id=l.scope_id where s.version_id=$1::uuid and s.commercial_class='BASE'",[original.version_id])).rows[0].unit_cost)).toBe(10);
 },30000);
 it("carries unresolved scoped and version-wide questions and invalidates stale pricing evidence",async()=>{
  const original=await save(),source=original.version_id;
  const context=(id:string)=>payload("select dpg_agent_private.read_estimate_revision_context($1::uuid,$2,$3::uuid) as payload",[key,"fixture-digest",id]);
  const before=await context(source),scopeId=before.scopes[0].id;
  await db.query("insert into public.estimate_open_questions(version_id,scope_id,question,blocks_pricing,created_by) values ($1::uuid,$2::uuid,'Verify patio area',true,$3::uuid),($1::uuid,null,'Confirm access',false,$3::uuid)",[source,scopeId,actor]);
  await db.query("insert into public.estimate_open_questions(version_id,scope_id,question,answer,status,blocks_pricing) values ($1::uuid,$2::uuid,'Resolved question','Confirmed','ANSWERED',true)",[source,scopeId]);
  const current=await context(source);expect(current.source_fingerprint).not.toBe(before.source_fingerprint);expect(current.questions).toHaveLength(3);
  const call="88888888-8888-4888-8888-888888888888";
  await db.query("insert into dpg_agent_private.execution_events values ($1::uuid,$2::uuid,$3::uuid,'create_estimate_revision','started')",[call,connection,actor]);
  const revise=(fingerprint:string)=>payload("select dpg_agent_private.create_estimate_revision($1::uuid,$2,$3::uuid,$4::jsonb) as payload",[key,"fixture-digest",call,JSON.stringify({source_version_id:source,source_fingerprint:fingerprint,revision_reason:"Question review",request_id:"fixture-question-clone"})]);
  await expect(revise(before.source_fingerprint)).rejects.toThrow(/Source estimate changed/);
  const result=await revise(current.source_fingerprint);expect(result.open_question_count).toBe(2);
  const clone=await context(result.version_id);expect(clone.questions).toHaveLength(2);
  const scoped=clone.questions.find((q:any)=>q.question==="Verify patio area");
  expect(scoped).toMatchObject({status:"OPEN",blocks_pricing:true,created_by:actor,answered_at:null});
  expect(scoped.scope_id).not.toBe(scopeId);expect(clone.scopes.some((x:any)=>x.id===scoped.scope_id)).toBe(true);
  expect(clone.questions.find((q:any)=>q.question==="Confirm access").scope_id).toBeNull();
  expect((await db.query<{n:number}>("select count(*)::int n from public.estimate_open_questions where version_id=$1::uuid",[source])).rows[0]?.n).toBe(3);
  await expect(db.query("insert into public.estimate_open_questions(version_id,scope_id,question) values ($1::uuid,$2::uuid,'Cross-version scope')",[result.version_id,scopeId])).rejects.toThrow(/Question scope must belong/);
 },30000);
 it("does not allow ordinary API roles to execute private estimating functions",async()=>{
  for(const signature of ["dpg_agent_private.find_estimate_rates(uuid,text,jsonb)","dpg_agent_private.create_estimate_bundle(uuid,text,uuid,jsonb,jsonb)","dpg_agent_private.read_estimate_revision_context(uuid,text,uuid)","dpg_agent_private.create_estimate_revision(uuid,text,uuid,jsonb)","dpg_agent_private.prepare_estimate_revision_edit(uuid,text,uuid,jsonb)","dpg_agent_private.apply_estimate_revision_edits(uuid,text,uuid,jsonb,jsonb)"]){
   const r=await db.query<{metadata:boolean;anon:boolean;authenticated:boolean}>("select has_function_privilege('dpg_agent_metadata',$1,'EXECUTE') as metadata,has_function_privilege('anon',$1,'EXECUTE') as anon,has_function_privilege('authenticated',$1,'EXECUTE') as authenticated",[signature]);
   expect(r.rows[0]).toEqual({metadata:true,anon:false,authenticated:false});
  }
  const helper=await db.query<{metadata:boolean;anon:boolean;authenticated:boolean}>("select has_function_privilege('dpg_agent_metadata','dpg_agent_private.estimate_revision_snapshot(uuid)','EXECUTE') as metadata,has_function_privilege('anon','dpg_agent_private.estimate_revision_snapshot(uuid)','EXECUTE') as anon,has_function_privilege('authenticated','dpg_agent_private.estimate_revision_snapshot(uuid)','EXECUTE') as authenticated");
  expect(helper.rows[0]).toEqual({metadata:false,anon:false,authenticated:false});
 },30000);
});
