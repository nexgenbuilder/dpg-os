import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach,beforeEach,describe,expect,it } from "vitest";

const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [actor,other,version,scope,line,material,vendor,rate]=[1,2,3,4,5,6,7,8].map(id) as [string,string,string,string,string,string,string,string];
const rev="2026-01-01T00:00:00+00:00";
let pg:PGlite;
const migration=(name:string)=>readFileSync(new URL("../../../drizzle/migrations/"+name+".sql",import.meta.url),"utf8");
beforeEach(async()=>{
  pg=new PGlite();
  // Minimal disposable schema with actual migration functions and explicit caller RLS.
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create function public.is_admin() returns boolean language sql stable as $$select auth.uid()='${actor}'::uuid$$;
    create function public.can_write(text) returns boolean language sql stable as $$select auth.uid()='${actor}'::uuid$$;
    create table public.profiles(id uuid primary key,is_active boolean not null);
    alter table public.profiles enable row level security;
    create policy fixture_read on public.profiles for select to authenticated using(true);
    create policy fixture_update on public.profiles for update to authenticated using(id=auth.uid() or public.is_admin()) with check(id=auth.uid() or public.is_admin());
    create policy fixture_insert on public.profiles for insert to authenticated with check(public.is_admin());
    create policy fixture_delete on public.profiles for delete to authenticated using(public.is_admin());
    create table public.estimate_versions(id uuid primary key,status text,updated_at timestamptz);
    create table public.estimate_scopes(id uuid primary key,version_id uuid,commercial_class text,updated_at timestamptz);
    create table public.estimate_cost_lines(id uuid primary key,scope_id uuid,line_type text,responsibility text,description text,
      updated_at timestamptz,unit_code text,unit_cost numeric,burden_factor numeric,quantity numeric,crew_size numeric,duration numeric,
      material_id uuid,vendor_id uuid,labor_class_id uuid,subcontractor_id uuid,basis text,basis_source_ref text,rate_snapshot jsonb default '{}');
    create function public.bump_line_revision() returns trigger language plpgsql as $$begin new.updated_at=clock_timestamp();return new;end$$;
    create trigger bump_line_revision before update on public.estimate_cost_lines for each row execute function public.bump_line_revision();
    create table public.estimate_factor_applications(id uuid primary key,version_id uuid,scope_id uuid,cost_line_id uuid,name text,factor_type text,value numeric,calculation_mode text,applies_to text,sort_order int);
    create table public.materials(id uuid primary key,is_active boolean);
    create table public.vendors(id uuid primary key,is_active boolean);
    create table public.vendor_material_rates(id uuid primary key,material_id uuid,vendor_id uuid,unit_code text,cost_per_unit numeric,effective_date date,expiration_date date,is_current boolean);
    create table public.labor_classes(id uuid primary key,is_active boolean);
    create table public.labor_rates(id uuid primary key,labor_class_id uuid,unit_code text,rate numeric,burden_factor numeric,effective_date date,expiration_date date,is_current boolean,cost_method text);
    create table public.subcontractors(id uuid primary key,status text);
    create table public.subcontractor_rates(id uuid primary key,subcontractor_id uuid,unit_code text,rate numeric,effective_date date,is_current boolean);
    create table public.audit_events(actor_id uuid,action text,record_type text,record_id uuid,record_label text,previous_value text,new_value text);
    grant select,insert,update,delete on all tables in schema public to authenticated;
    insert into public.profiles values('${actor}',true),('${other}',false);
    insert into public.estimate_versions values('${version}','DRAFT','${rev}');
    insert into public.estimate_scopes values('${scope}','${version}','BASE','${rev}');
    insert into public.estimate_cost_lines(id,scope_id,line_type,responsibility,description,updated_at,unit_code,unit_cost,burden_factor,quantity,crew_size,duration,material_id)
      values('${line}','${scope}','MATERIAL','DPG','Pavers','${rev}','SQFT',20,0,10,1,1,'${material}');
    insert into public.materials values('${material}',true);
    insert into public.vendors values('${vendor}',true);
    insert into public.vendor_material_rates values('${rate}','${material}','${vendor}','SQFT',30,'2020-01-01',null,true);
  `);
  await pg.exec(migration("0038_profile_activation_guard"));
  await pg.exec(migration("0039_reviewed_catalog_rate"));
  await asUser(actor);
},30_000);
afterEach(async()=>{await pg?.close();});
async function asUser(user:string){
  await pg.exec("reset role; set role authenticated;");
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
}
const quote={id:rate,kind:"MATERIAL",entityId:material,vendorId:vendor,unit:"SQFT",rate:30,burden:0,effective:"2020-01-01",expires:null,current:true,active:true,method:null};
const state={scopes:{[scope]:rev},lines:{[line]:rev},factors:{}};
const apply=(q:object=quote,s:object=state)=>pg.query("select public.apply_reviewed_catalog_rate($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)",[version,scope,line,rev,rev,rev,JSON.stringify(q),JSON.stringify(s)]);
const cost=async()=>Number((await pg.query<{unit_cost:string}>("select unit_cost from public.estimate_cost_lines")).rows[0]?.unit_cost);
const audits=async()=>Number((await pg.query<{n:string}>("select count(*) as n from public.audit_events")).rows[0]?.n);

describe("reviewed catalog rate transaction",()=>{
  it("applies exactly the reviewed quote and rejects a duplicate",async()=>{
    await apply(); expect(await cost()).toBe(30); expect(await audits()).toBe(1);
    await expect(apply()).rejects.toThrow(); expect(await audits()).toBe(1);
  });
  it("rejects tampered and superseded quotes",async()=>{
    await expect(apply({...quote,rate:1})).rejects.toThrow();
    await pg.exec("update public.vendor_material_rates set is_current=false");
    await expect(apply()).rejects.toThrow(); expect(await cost()).toBe(20);
  });
  it("rejects changed factors and locked versions",async()=>{
    await pg.query("insert into public.estimate_factor_applications(id,version_id,name,factor_type,value,calculation_mode,applies_to,sort_order) values($1,$2,'New','FLAT',10,'ADDITIVE','PROJECT',0)",[id(9),version]);
    await expect(apply()).rejects.toThrow(); expect(await cost()).toBe(20);
    await pg.exec("delete from public.estimate_factor_applications; update public.estimate_versions set status='APPROVED'");
    await expect(apply()).rejects.toThrow(); expect(await audits()).toBe(0);
  });
  it("rolls back pricing if audit insertion is denied",async()=>{
    await pg.exec("reset role; revoke insert on public.audit_events from authenticated;");
    await asUser(actor);
    await expect(apply()).rejects.toThrow(); expect(await cost()).toBe(20); expect(await audits()).toBe(0);
  });
  it("denies a non-estimator and prevents self-reactivation",async()=>{
    await asUser(other);
    await expect(apply()).rejects.toThrow();
    await expect(pg.query("update public.profiles set is_active=true where id=$1",[other])).rejects.toThrow();
    await asUser(actor);
    await pg.query("update public.profiles set is_active=true where id=$1",[other]);
    expect((await pg.query<{is_active:boolean}>("select is_active from public.profiles where id=$1",[other])).rows[0]?.is_active).toBe(true);
  });
});
