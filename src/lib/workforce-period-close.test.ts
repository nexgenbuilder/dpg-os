import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import {beforeEach,afterEach,it,expect} from "vitest";
const actor="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
let pg:PGlite;
async function user(id:string){await pg.exec("reset role; set role authenticated");await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);}
beforeEach(async()=>{
 pg=new PGlite();
 await pg.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.profiles(id uuid primary key,is_active boolean not null);
 create table public.projects(id uuid primary key);
 create table public.expenses(id uuid primary key,vendor text,category text,amount numeric,expense_date date,project_id uuid references public.projects(id));
 create function public.can_write(text) returns boolean language sql stable as $$select $1='finance' and auth.uid()='${actor}'::uuid$$;
 grant usage on schema auth to authenticated;
 grant select on public.profiles,public.projects to authenticated;
 grant select,insert,update,delete on public.expenses to authenticated;
 insert into public.profiles values('${actor}',true),('${other}',true);`);
 for(const f of ["0052_workforce_timekeeping","0053_workforce_week","0054_workforce_revisions","0055_workforce_period_close"])await pg.exec(readFileSync(new URL("../../drizzle/migrations/"+f+".sql",import.meta.url),"utf8"));
 await user(actor);
},30000);
afterEach(async()=>{await pg?.close();});
async function setup(){const e=(await pg.query<{id:string}>("insert into public.workforce_employees(full_name,hourly_rate_cents) values('Fixture',2500) returning id")).rows[0]!.id;const d=(await pg.query<{id:string}>("insert into public.workforce_days(employee_id,work_date,scheduled_minutes) values($1,'2020-01-01',480) returning id",[e])).rows[0]!.id;return {e,d};}
async function snapshot(){return (await pg.query<{s:unknown}>("select public.read_workforce_period_snapshot('2020-01-01','2020-01-07') s")).rows[0]!.s;}
async function close(s:unknown){return pg.query("insert into public.workforce_period_closes(period_start,period_end,reviewed_days,review_note) values('2020-01-01','2020-01-07',$1::jsonb,'Fixture review') returning id",[JSON.stringify(s)]);}
it("rejects pending and stale snapshots, closes confirmed records, denies late changes",async()=>{
 const {e,d}=await setup();const pending=await snapshot();await expect(close(pending)).rejects.toThrow();
 await pg.query("select public.confirm_workforce_days(array[$1::uuid],480)",[d]);await expect(close(pending)).rejects.toThrow();
 await close(await snapshot());await expect(close(await snapshot())).rejects.toThrow();
 await expect(pg.query("insert into public.workforce_days(employee_id,work_date,scheduled_minutes) values($1,'2020-01-02',480)",[e])).rejects.toThrow();
 await expect(pg.query("insert into public.workforce_day_revisions(day_id,revision,expected_original_actual_minutes,allocations,reason) values($1,1,480,$2::jsonb,'Correction')",[d,JSON.stringify([{project_id:null,scheduled_minutes:480,actual_minutes:420}])])).rejects.toThrow();
 await user(other);await expect(snapshot()).rejects.toThrow();expect((await pg.query("select id from public.workforce_period_closes")).rows).toEqual([]);
});

it("retains one existing expense, rejects stale evidence and duplicate links",async()=>{
 const {d}=await setup();
 await pg.query("select public.confirm_workforce_days(array[$1::uuid],480)",[d]);
 const period=(await close(await snapshot())).rows[0] as {id:string};
 const expense="00000000-0000-4000-8000-000000000003";
 await pg.query("insert into public.expenses(id,vendor,category,amount,expense_date) values($1,'Payroll provider','Labor',200,'2020-01-08')",[expense]);
 const evidence={id:expense,vendor:"Payroll provider",category:"Labor",amount:200,expense_date:"2020-01-08",project_id:null};
 const link=(value:object)=>pg.query("insert into public.workforce_period_expense_links(period_id,expense_id,reviewed_expense,note) values($1,$2,$3::jsonb,'Reviewed expense evidence') returning id",[period.id,expense,JSON.stringify(value)]);
 await expect(link({...evidence,amount:201})).rejects.toThrow();
 await link(evidence);await expect(link(evidence)).rejects.toThrow();
 expect((await pg.query("select count(*)::int as n from public.expenses")).rows).toEqual([{n:1}]);
 await expect(pg.exec("delete from public.expenses")).rejects.toThrow();
 await pg.exec("update public.expenses set amount=201");
 expect((await pg.query("select reviewed_expense->>'amount' as original_amount from public.workforce_period_expense_links")).rows).toEqual([{original_amount:"200"}]);
 await expect(pg.exec("update public.workforce_period_expense_links set note='Changed'")).rejects.toThrow();
 await user(other);
 expect((await pg.query("select id from public.workforce_period_expense_links")).rows).toEqual([]);
});
