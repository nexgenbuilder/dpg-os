import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import {afterEach,beforeEach,expect,it} from "vitest";
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const actor=id(1),outsider=id(2),inactive=id(3),project=id(4);
const path=(n:number,sha:string)=>actor+"/"+id(n)+"/"+sha+".png";
const hash=(n:number)=>String(n).repeat(64);
const draft={vendor:"Supply Co",date:"2020-01-01",receiptNumber:"R1",currency:"USD",items:[{description:"Pavers",sku:"A",quantity:"2",unit:"EA",unitPrice:"10.50",lineTotal:"21.00"}],subtotal:"21.00",tax:"1.50",discount:"0",otherCharges:"0",total:"22.50",warnings:[]};
let pg:PGlite;
beforeEach(async()=>{
 pg=new PGlite();
 await pg.exec(`
 create role anon; create role authenticated;
 create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 create table public.profiles(id uuid primary key,is_active boolean not null,full_name text not null default 'Fixture employee');
 create table public.user_roles(user_id uuid,role text);
 insert into public.user_roles values('${actor}','owner_admin');
 create function public.can_write(text) returns boolean language sql stable as $$select $1='finance' and auth.uid() in ('${actor}'::uuid,'${inactive}'::uuid)$$;
 create table public.projects(id uuid primary key);
 create table public.expenses(id uuid primary key,vendor text not null,category text not null,amount numeric(12,2) not null,expense_date date not null,project_id uuid references public.projects(id),receipt_url text,description text,entered_by uuid references public.profiles(id));
 create table public.audit_events(actor_id uuid,action text,record_type text,record_id uuid,record_label text,new_value text);
 create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema auth,storage to authenticated;
 grant select on public.profiles,public.projects to authenticated;
 grant select,insert,update,delete on public.expenses to authenticated;
 grant select,insert on public.audit_events,storage.objects to authenticated;
 insert into public.profiles(id,is_active) values('${actor}',true),('${outsider}',true),('${inactive}',false);
 insert into public.projects values('${project}');
 `);
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0029_receipt_intake.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0044_receipt_allocation_plans.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0045_receipt_cost_publications.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0046_receipt_review_drafts.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0047_receipt_pdf_support.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0048_receipt_draft_originals.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0049_receipt_batch_recognition.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0050_company_receipt_command.sql",import.meta.url),"utf8"));
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0051_receipt_intake_allocations.sql",import.meta.url),"utf8"));
 await asUser(actor);
},30_000);
afterEach(async()=>{await pg?.close();});
async function asUser(user:string){await pg.exec("reset role; set role authenticated;");await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);}
async function original(n:number,sha:string){await pg.query("insert into storage.objects values('expense-receipts',$1)",[path(n,sha)]);}
const post=(n:number,sha:string,review:object=draft,ack=false)=>pg.query("select public.post_reviewed_expense($1,$2,$3,$4::jsonb,$5,'Materials',$6)",[id(n),path(n,sha),sha,JSON.stringify(review),project,ack]);
async function counts(){return (await pg.query<{expenses:number;receipts:number;audits:number}>("select (select count(*)::int from public.expenses) as expenses,(select count(*)::int from public.expense_receipts) as receipts,(select count(*)::int from public.audit_events) as audits")).rows[0];}
it("posts one reconciled expense, retains the reviewed items and makes identical retries safe",async()=>{
 await original(10,hash(1));await post(10,hash(1));await post(10,hash(1));
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
 const r=await pg.query<{amount:string;project_id:string;reviewed:typeof draft}>("select e.amount,e.project_id,r.reviewed from public.expenses e join public.expense_receipts r on r.expense_id=e.id");
 expect(Number(r.rows[0]?.amount)).toBe(22.5);expect(r.rows[0]?.project_id).toBe(project);expect(r.rows[0]?.reviewed.items).toEqual(draft.items);
 await expect(pg.exec("update public.expenses set amount=99")).rejects.toThrow();
 await expect(pg.exec("delete from public.expenses")).rejects.toThrow();
 await pg.exec("update public.expenses set project_id=null");
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
});
it("requires original evidence and reconciled totals; rolls back all financial writes on failure",async()=>{
 await expect(post(10,hash(1))).rejects.toThrow();
 await original(10,hash(1));
 await expect(post(10,hash(1),{...draft,total:"99.00"})).rejects.toThrow();
 expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
 await pg.exec("reset role; revoke insert on public.audit_events from authenticated;");
 await asUser(actor);await expect(post(10,hash(1))).rejects.toThrow();
 expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
});
it("blocks exact duplicate images and receipt numbers; requires review of similar purchases",async()=>{
 await original(10,hash(1));await post(10,hash(1));
 await original(11,hash(1));await expect(post(11,hash(1),{...draft,receiptNumber:"R2"},true)).rejects.toThrow();
 await original(12,hash(2));await expect(post(12,hash(2),{...draft,receiptNumber:" r1 "},true)).rejects.toThrow();
 await expect(post(12,hash(2),{...draft,receiptNumber:"R2"})).rejects.toThrow();
 await post(12,hash(2),{...draft,receiptNumber:"R2"},true);
 expect(await counts()).toEqual({expenses:2,receipts:2,audits:2});
});
it("denies non-finance and inactive staff receipt evidence and posting",async()=>{
 await original(10,hash(1));await post(10,hash(1));
 for(const user of [outsider,inactive]){
  await asUser(user);
  expect((await pg.query("select * from public.expense_receipts")).rows).toHaveLength(0);
  expect((await pg.query("select * from storage.objects")).rows).toHaveLength(0);
  await expect(post(11,hash(2))).rejects.toThrow();
 }
});

it("saves immutable receipt allocation plans without changing the posted expense",async()=>{
 await original(10,hash(1));await post(10,hash(1));
 const save=(revision:number,assignments:object[],expected:string|null=project)=>pg.query("insert into public.expense_receipt_allocation_plans(expense_id,revision,expected_project_id,assignments,note) values($1,$2,$3,$4::jsonb,'Reviewed allocation') returning id",[id(10),revision,expected,JSON.stringify(assignments)]);
 await expect(save(1,[])).rejects.toThrow();
 await expect(save(1,[{line:1,project_id:project}])).rejects.toThrow();
 await expect(save(1,[{line:0,project_id:id(99)}])).rejects.toThrow();
 await save(1,[{line:0,project_id:null}]);
 await expect(save(1,[{line:0,project_id:project}])).rejects.toThrow();
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
 expect((await pg.query("select project_id from public.expenses")).rows).toEqual([{project_id:project}]);
 await expect(pg.exec("update public.expense_receipt_allocation_plans set note='Overwrite'")).rejects.toThrow();
 await pg.exec("update public.expenses set project_id=null");
 await expect(save(2,[{line:0,project_id:project}])).rejects.toThrow();
 await save(2,[{line:0,project_id:project}],null);
 await asUser(outsider);expect((await pg.query("select id from public.expense_receipt_allocation_plans")).rows).toEqual([]);
});

it("keeps plans inactive until release, publishes exact cost rows without duplicating the expense",async()=>{
 const second=id(5);
 await pg.exec("reset role");await pg.query("insert into public.projects values($1)",[second]);await asUser(actor);
 const split={...draft,items:[{...draft.items[0],description:"A",lineTotal:"10.00"},{...draft.items[0],description:"B",lineTotal:"11.00"}]};
 await original(10,hash(1));await post(10,hash(1),split);
 const assignments=[{line:0,project_id:project},{line:1,project_id:second}];
 const plan=(await pg.query<{id:string}>("insert into public.expense_receipt_allocation_plans(expense_id,revision,expected_project_id,assignments,note) values($1,1,$2,$3::jsonb,'Review') returning id",[id(10),project,JSON.stringify(assignments)])).rows[0]!.id;
 const publish=()=>pg.query("insert into public.expense_allocation_publications(expense_id,plan_id) values($1,$2)",[id(10),plan]);
 await expect(publish()).rejects.toThrow();
 expect((await pg.query("select project_id from public.expense_project_cost_rows")).rows).toEqual([{project_id:project}]);
 await expect(pg.exec("update public.receipt_allocation_release set enabled=true")).rejects.toThrow();
 await pg.exec("reset role;update public.receipt_allocation_release set enabled=true");await asUser(actor);
 await publish();await expect(publish()).rejects.toThrow();
 const rows=(await pg.query<{project_id:string;amount:string}>("select project_id,amount from public.expense_project_cost_rows order by project_id")).rows;
 expect(rows.map(r=>[r.project_id,Number(r.amount)])).toEqual([[project,10.71],[second,11.79]]);
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
 await expect(pg.exec("update public.expenses set project_id=null")).rejects.toThrow();
 await asUser(outsider);expect((await pg.query("select id from public.expense_project_cost_rows")).rows).toHaveLength(2);
 expect((await pg.query("select id from public.expense_receipt_allocation_plans")).rows).toEqual([]);
});

it("saves owner drafts without expense creation, rejects stale edits and changed source at posting",async()=>{
 const save=(n:number,sha:string)=>pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review,project_id,attribution_chosen,category) values($1,$2,'image/png',100,$3::jsonb,$4,true,'Materials')",[id(n),sha,JSON.stringify(draft),project]);
 await save(10,hash(1));expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
 await pg.exec("update public.expense_receipt_drafts set category='Supplies',revision=2");
 await expect(pg.exec("update public.expense_receipt_drafts set category='Stale',revision=2")).rejects.toThrow();
 await expect(pg.exec("update public.expense_receipt_drafts set source_sha256=repeat('2',64),revision=3")).rejects.toThrow();
 await asUser(outsider);expect((await pg.query("select id from public.expense_receipt_draft_queue")).rows).toEqual([]);
 await expect(save(11,hash(2))).rejects.toThrow();
 await asUser(inactive);expect((await pg.query("select id from public.expense_receipt_drafts")).rows).toEqual([]);
 await asUser(actor);await original(10,hash(2));await expect(post(10,hash(2))).rejects.toThrow();
 expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
 await original(10,hash(1));await post(10,hash(1));
 expect((await pg.query("select status from public.expense_receipt_draft_queue")).rows).toEqual([{status:"posted"}]);
 await expect(pg.exec("update public.expense_receipt_drafts set revision=3")).rejects.toThrow();
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
});
it("archives an unposted draft without creating costs",async()=>{
 await pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review) values($1,$2,'image/png',100,$3::jsonb)",[id(10),hash(1),JSON.stringify(draft)]);
 await pg.exec("update public.expense_receipt_drafts set archived=true,revision=2");
 expect((await pg.query("select status from public.expense_receipt_draft_queue")).rows).toEqual([{status:"archived"}]);
 await original(10,hash(1));await expect(post(10,hash(1))).rejects.toThrow();
 expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
});

it("gates PDF paths independently while retaining one original receipt record",async()=>{
 const pdfPath=actor+"/"+id(10)+"/"+hash(1)+".pdf";
 const upload=()=>pg.query("insert into storage.objects values('expense-receipts',$1)",[pdfPath]);
 const save=()=>pg.query("select public.post_reviewed_expense($1,$2,$3,$4::jsonb,$5,'Materials',false)",[id(10),pdfPath,hash(1),JSON.stringify(draft),project]);
 await expect(upload()).rejects.toThrow();
 await expect(pg.exec("update public.receipt_pdf_release set enabled=true")).rejects.toThrow();
 await pg.exec("reset role;update public.receipt_pdf_release set enabled=true");await asUser(actor);
 await upload();await save();await save();
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
 expect((await pg.query("select storage_path from public.expense_receipts")).rows).toEqual([{storage_path:pdfPath}]);
});

it("retains draft original privately and makes the same path available to finance after posting",async()=>{
 const peer=id(8);
 await pg.exec("reset role");
 await pg.query("insert into public.profiles(id,is_active) values($1,true)",[peer]);
 await pg.exec(`create or replace function public.can_write(text) returns boolean language sql stable as $$select $1='finance' and auth.uid() in ('${actor}'::uuid,'${peer}'::uuid,'${inactive}'::uuid)$$;`);
 await asUser(actor);
 await pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review) values($1,$2,'image/png',100,$3::jsonb)",[id(10),hash(1),JSON.stringify(draft)]);
 expect((await pg.query("select original_retained from public.expense_receipt_draft_queue")).rows).toEqual([{original_retained:false}]);
 await original(10,hash(1));
 expect((await pg.query("select original_retained from public.expense_receipt_draft_queue")).rows).toEqual([{original_retained:true}]);
 await asUser(peer);expect((await pg.query("select name from storage.objects")).rows).toEqual([]);
 expect((await pg.query("select id from public.expense_receipt_draft_queue")).rows).toEqual([]);
 await asUser(actor);await post(10,hash(1));expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
 await asUser(peer);expect((await pg.query("select name from storage.objects")).rows).toEqual([{name:path(10,hash(1))}]);
 await asUser(inactive);expect((await pg.query("select name from storage.objects")).rows).toEqual([]);
});

it("requires release and retained blank draft, consumes immutable recognition reservations",async()=>{
 const blank={"vendor":null,"date":null,"receiptNumber":null,"currency":null,"items":[{"description":"","sku":null,"quantity":null,"unit":null,"unitPrice":null,"lineTotal":null}],"subtotal":null,"tax":null,"discount":null,"otherCharges":null,"total":null,"warnings":[]};
 const reserve=()=>pg.query("insert into public.receipt_recognition_attempts(draft_id,draft_revision) values($1,1) returning id",[id(10)]);
 await pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review) values($1,$2,'image/png',100,$3::jsonb)",[id(10),hash(1),JSON.stringify(blank)]);
 await expect(reserve()).rejects.toThrow();
 await expect(pg.exec("update public.receipt_batch_recognition_release set enabled=true")).rejects.toThrow();
 await pg.exec("reset role;update public.receipt_batch_recognition_release set enabled=true");await asUser(actor);
 await expect(reserve()).rejects.toThrow();await original(10,hash(1));await reserve();
 await expect(reserve()).rejects.toThrow();
 await expect(pg.exec("delete from public.receipt_recognition_attempts")).rejects.toThrow();
 await pg.query("update public.expense_receipt_drafts set review=$1::jsonb,revision=2 where id=$2",[JSON.stringify(draft),id(10)]);
 await expect(pg.query("insert into public.receipt_recognition_attempts(draft_id,draft_revision) values($1,2)",[id(10)])).rejects.toThrow();
 expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
 await asUser(outsider);expect((await pg.query("select id from public.receipt_recognition_attempts")).rows).toEqual([]);
});

it("owner overview is summary-only, detects incomplete arithmetic and excludes posted drafts",async()=>{
 const peer=id(9),empty={"vendor":null,"date":null,"receiptNumber":null,"currency":null,"items":[{"description":"","sku":null,"quantity":null,"unit":null,"unitPrice":null,"lineTotal":null}],"subtotal":null,"tax":null,"discount":null,"otherCharges":null,"total":null,"warnings":[]};
 await pg.exec("reset role");
 await pg.query("insert into public.profiles(id,is_active,full_name) values($1,true,'Peer fixture')",[peer]);
 await pg.exec(`create or replace function public.can_write(text) returns boolean language sql stable as $$select $1='finance' and auth.uid() in ('${actor}'::uuid,'${peer}'::uuid,'${inactive}'::uuid)$$;`);
 await asUser(peer);
 await pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review) values($1,$2,'image/png',100,$3::jsonb)",[id(11),hash(2),JSON.stringify(empty)]);
 await expect(pg.exec("select public.read_company_receipt_command(current_date-6,current_date)")).rejects.toThrow();
 await asUser(actor);
 await pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review,project_id,attribution_chosen,category) values($1,$2,'image/png',100,$3::jsonb,$4,true,'Materials')",[id(10),hash(1),JSON.stringify({...draft,total:"22.51"}),project]);
 await original(10,hash(1));
 const get=async()=> (await pg.query<{snapshot:{drafts:Record<string,unknown>[];activity:unknown[]}}>("select public.read_company_receipt_command((now() at time zone 'UTC')::date-6,(now() at time zone 'UTC')::date) snapshot")).rows[0]!.snapshot;
 let s=await get();expect(s.drafts).toHaveLength(2);
 expect(s.drafts.find(d=>d["id"]===id(10))).toMatchObject({original_retained:true,review_issue:true,blank:false});
 const other=s.drafts.find(d=>d["id"]===id(11))!;
 expect(other).toMatchObject({employee_name:"Peer fixture",original_retained:false,blank:true});
 for(const k of ["review","source_sha256","source_mime","storage_path","source_size","project_id"])expect(other).not.toHaveProperty(k);
 expect((await pg.query("select id from public.expense_receipt_drafts where id=$1",[id(11)])).rows).toEqual([]);
 await pg.query("update public.expense_receipt_drafts set review=$1::jsonb,revision=2 where id=$2",[JSON.stringify(draft),id(10)]);
 s=await get();expect(s.drafts.find(d=>d["id"]===id(10))).toMatchObject({review_issue:false});
 await post(10,hash(1));s=await get();expect(s.drafts).toHaveLength(1);
 await asUser(inactive);await expect(pg.exec("select public.read_company_receipt_command(current_date-6,current_date)")).rejects.toThrow();
});

it("posts initial split atomically only after release and saved revision review; retries do not duplicate",async()=>{
 const second=id(5);
 await pg.exec("reset role");await pg.query("insert into public.projects values($1)",[second]);await asUser(actor);
 const split={...draft,items:[{...draft.items[0],description:"A",lineTotal:"10.00"},{...draft.items[0],description:"B",lineTotal:"11.00"}]};
 const assignments=[{line:0,project_id:project},{line:1,project_id:second}];
 await pg.query("insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review,attribution_chosen,category,intake_assignments) values($1,$2,'image/png',100,$3::jsonb,true,'Materials',$4::jsonb)",[id(10),hash(1),JSON.stringify(split),JSON.stringify(assignments)]);
 await original(10,hash(1));
 const submit=(revision:number,a=assignments)=>pg.query("select public.post_reviewed_split_expense($1,$2,$3,$4::jsonb,'Materials',false,$5::jsonb,$6)",[id(10),path(10,hash(1)),hash(1),JSON.stringify(split),JSON.stringify(a),revision]);
 await expect(submit(1)).rejects.toThrow();expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
 await pg.exec("reset role;update public.receipt_allocation_release set enabled=true");await asUser(actor);
 await expect(pg.query("select public.post_reviewed_expense($1,$2,$3,$4::jsonb,NULL,\u0027Materials\u0027,false)",[id(10),path(10,hash(1)),hash(1),JSON.stringify(split)])).rejects.toThrow();
 expect(await counts()).toEqual({expenses:0,receipts:0,audits:0});
 await expect(submit(2)).rejects.toThrow();await expect(submit(1,[{line:0,project_id:second},{line:1,project_id:project}])).rejects.toThrow();
 await submit(1);await submit(1);
 expect(await counts()).toEqual({expenses:1,receipts:1,audits:1});
 const rows=(await pg.query<{amount:string}>("select amount from public.expense_project_cost_rows order by project_id")).rows;
 expect(rows.map(r=>Number(r.amount))).toEqual([10.71,11.79]);
 await expect(submit(1,[{line:0,project_id:second},{line:1,project_id:project}])).rejects.toThrow();
});
