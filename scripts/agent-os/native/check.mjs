import {createHash} from "node:crypto";
import postgres from "postgres";
import { readFileSync, readdirSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import assert from "node:assert/strict";
if (!process.env.FIXTURE_DIR?.startsWith("/"))
  throw Error("Use native/run.sh to create a disposable cluster.");
const sql = postgres({
  host: process.env.FIXTURE_DIR,
  port: 35439,
  username: "postgres",
  database: "postgres",
  onnotice: () => {},
});
try {
  await sql.unsafe(`create publication supabase_realtime;create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz,not_after timestamptz);
alter table auth.users enable row level security;alter table auth.sessions enable row level security;
create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text);alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select (string_to_array($1,'/'))[1:array_length(string_to_array($1,'/'),1)-1]$$;
grant usage on schema auth,storage to authenticated,anon; grant select,insert on storage.objects to authenticated;`);
  // Managed Supabase public defaults are additive to later explicit GRANTs.
  await sql.unsafe(`alter default privileges in schema public grant select,insert,update,delete,truncate,references,trigger on tables to anon,authenticated,service_role;
  alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
  alter default privileges in schema public grant usage,select,update on sequences to anon,authenticated,service_role;`);
  for (const f of readdirSync("supabase/migrations").sort())
    await sql.unsafe(readFileSync("supabase/migrations/" + f, "utf8"));
  const root = "drizzle/migrations",
    j = JSON.parse(readFileSync(root + "/meta/_journal.json")),
    entries = j.entries;
  const dir=process.env.FIXTURE_DIR+"/migrations";
  mkdirSync(dir+"/meta",{recursive:true});
  for(const e of entries)copyFileSync(root+"/"+e.tag+".sql",dir+"/"+e.tag+".sql");
  const baseline = JSON.parse(readFileSync("scripts/agent-os/native/live-journal.json"));
  // Original Lovable history is now merged; the tracked 0032 file has its original final newline.
  const mediaPath = dir + "/" + entries[32].tag + ".sql";
  assert.equal(createHash("sha256").update(readFileSync(mediaPath)).digest("hex"), baseline[32].hash);
  const runThrough=async count=>{
    writeFileSync(dir+"/meta/_journal.json",JSON.stringify({...j,entries:entries.slice(0,count)}));
    await migrate(drizzle(sql),{migrationsFolder:dir});
  };
  // Preserve the historic commit boundaries, including ALTER TYPE ADD VALUE.
  for(let count=1;count<=35;count++)await runThrough(count);
  await sql`insert into public.timesheet_entries(worker_name,work_date,regular_hours) values('Synthetic legacy worker','2020-02-01',8)`;
  await runThrough(entries.length);
  await runThrough(entries.length);
  assert.deepEqual(entries.map(e=>e.idx),Array.from({length:entries.length},(_,i)=>i));
  const history=await sql`select hash,created_at from drizzle.__drizzle_migrations order by id`;
  assert.deepEqual(history.map(r=>[r.hash,Number(r.created_at)]),entries.map(e=>[createHash("sha256").update(readFileSync(dir+"/"+e.tag+".sql")).digest("hex"),e.when]));
  assert.equal((await sql`select count(*)::int n from public.timesheet_entries`)[0].n,1);
  assert.equal((await sql`select count(*)::int n from public.workforce_employees`)[0].n,0);
  assert.deepEqual(history.slice(0, 35).map(r => ({hash:r.hash,stamp:String(r.created_at)})), baseline);
  const [media] = await sql.unsafe(readFileSync("scripts/agent-os/native/media-catalog.sql","utf8"));
  assert.equal(Number(media.facts),86);
  assert.equal(media.fingerprint,"1f18f3f2218e53369b56798579ad5f2e");
  const [privileges] = await sql`select pg_get_userbyid(p.proowner) as function_owner,
    has_function_privilege('anon',p.oid,'execute') as anonymous_execute,
    has_function_privilege('authenticated',p.oid,'execute') as employee_execute,
    has_function_privilege('dpg_agent_metadata',p.oid,'execute') as runtime_execute,
    has_any_column_privilege('dpg_agent_metadata','public.tasks','select') as runtime_task_read,
    r.rolsuper or r.rolbypassrls or r.rolcanlogin as elevated_owner
    from pg_proc p join pg_roles r on r.oid=p.proowner
    where p.oid='dpg_agent_private.read_durable_my_work(uuid,text,uuid)'::regprocedure`;
  assert.deepEqual(privileges, {
    function_owner: "dpg_agent_work_reader",
    anonymous_execute: false,
    employee_execute: false,
    runtime_execute: true,
    runtime_task_read: false,
    elevated_owner: false,
  });
  console.log("PASS ordered migration and journal rerun");
  const releaseFlags = await sql`select enabled from public.receipt_allocation_release union all
    select enabled from public.receipt_batch_recognition_release union all select enabled from public.receipt_pdf_release`;
  assert.deepEqual(releaseFlags.map(row => row.enabled), [false,false,false]);
  const actor = "00000000-0000-4000-8000-000000000001",
    other = "00000000-0000-4000-8000-000000000002";
  await sql`insert into auth.users(id,email) values (${actor},'accounting@example.invalid'),(${other},'field@example.invalid')`;
  await sql`insert into public.user_roles(user_id,role) values (${actor},'accounting'),(${other},'field') on conflict do nothing`;
  async function asEmployee(id, run, aal = "aal1") {
    return sql.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      await tx`select set_config('request.jwt.claims',${JSON.stringify({ sub: id, aal })},true)`;
      return run(tx);
    });
  }
  async function waitForBlockedWriter(tx) {
    const [{ pid }] = await tx`select pg_backend_pid() pid`;
    for (let attempt = 0; attempt < 150; attempt++) {
      if (
        (
          await sql`select exists(select 1 from pg_stat_activity where ${pid}::int=any(pg_blocking_pids(pid))) waiting`
        )[0].waiting
      )
        return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw Error("Expected concurrent writer did not wait on the transaction");
  }
  const employee = await asEmployee(
    actor,
    async (tx) =>
      (
        await tx`insert into public.workforce_employees(full_name,hourly_rate_cents) values ('Synthetic crew member',2500) returning id`
      )[0].id,
  );
  const addDay = (tx, date) =>
    tx`insert into public.workforce_days(employee_id,work_date,scheduled_minutes) values (${employee},${date},480) returning id`;
  const race = await Promise.allSettled(
    [1, 2].map(() => asEmployee(actor, (tx) => addDay(tx, "2020-01-01"))),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const day = race.find((r) => r.status === "fulfilled").value[0].id;
  await asEmployee(
    actor,
    (tx) => tx`select public.confirm_workforce_days(array[${day}::uuid],480)`,
  );
  await asEmployee(
    actor,
    (tx) =>
      tx`insert into public.workforce_day_revisions(day_id,revision,expected_original_actual_minutes,allocations,reason) values (${day},1,480,'[{"project_id":null,"scheduled_minutes":480,"actual_minutes":420}]','Synthetic correction')`,
  );
  let late;
  await asEmployee(actor, async (tx) => {
    await tx`insert into public.workforce_period_closes(period_start,period_end,reviewed_days,review_note) values('2020-01-01','2020-01-07',public.read_workforce_period_snapshot('2020-01-01','2020-01-07'),'Synthetic close')`;
    late = Promise.allSettled([asEmployee(actor, (tx) => addDay(tx, "2020-01-02"))]);
    await waitForBlockedWriter(tx);
  });
  const [lateResult] = await late;
  assert.equal(lateResult.status, "rejected");
  assert.match(lateResult.reason.message, /closed timekeeping period/);
  assert.equal(
    (await asEmployee(other, (tx) => tx`select id from public.workforce_period_closes`)).length,
    0,
  );
  await assert.rejects(asEmployee(other, (tx) => addDay(tx, "2020-01-10")));
  console.log(
    "PASS concurrent scheduling, confirmation, correction, close versus late write and field role isolation",
  );
  const connectionId = "00000000-0000-4000-8000-000000000006";
  await sql`insert into dpg_agent_private.connections(id,employee_id,provider,label,scopes,status,expires_at) values(${connectionId},${actor},'other','Fixture task review',array['work.propose'],'active',now()+interval '1 day')`;
  await sql`insert into dpg_agent_private.credentials(id,connection_id,digest,expires_at) values(gen_random_uuid(),${connectionId},repeat('f',64),now()+interval '1 day')`;
  async function propose() {
    return (
      await asEmployee(
        actor,
        (tx) =>
          tx`insert into public.agent_task_requests(id,employee_id,connection_id,connection_revision,title,description,priority,due_at) values(gen_random_uuid(),${actor},${connectionId},1,'Synthetic follow-up','','HIGH',now()+interval '1 day') returning id`,
      )
    )[0].id;
  }
  const approve = (requestId, who = actor, aal = "aal2") =>
    asEmployee(
      who,
      (tx) =>
        tx`update public.agent_task_requests set status='APPROVED' where id=${requestId} returning status`,
      aal,
    );
  const firstRequest = await propose();
  assert.equal((await approve(firstRequest, other)).length, 0);
  assert.equal((await approve(firstRequest, actor, "aal1")).length, 0);
  assert.equal((await approve(firstRequest))[0].status, "APPROVED");
  assert.equal(
    (
      await sql`select count(*)::int n from public.audit_events where record_id=${firstRequest} and action='AGENT_TASK_APPROVED'`
    )[0].n,
    1,
  );
  const secondRequest = await propose();
  let decision;
  await sql.begin(async (tx) => {
    await tx`update dpg_agent_private.connections set status='revoked',revision=revision+1 where id=${connectionId}`;
    decision = Promise.allSettled([approve(secondRequest)]);
    await waitForBlockedWriter(tx);
  });
  const [outcome] = await decision;
  assert.equal(outcome.status, "rejected");
  assert.match(outcome.reason.message, /connection unavailable/i);
  assert.equal(
    (await sql`select count(*)::int n from public.tasks where id=${secondRequest}`)[0].n,
    0,
  );
  assert.equal(
    (await sql`select status from public.agent_task_requests where id=${secondRequest}`)[0].status,
    "PENDING",
  );
  console.log(
    "PASS employee and MFA approval boundary, task audit and concurrent revocation versus approval",
  );
  const sha = "a".repeat(64);
  const receiptId = "00000000-0000-4000-8000-000000000010";
  const original = actor + "/" + receiptId + "/" + sha + ".png";
  const reviewed = {
    vendor: "Synthetic supplier",
    date: "2020-01-01",
    receiptNumber: "SYN-1",
    currency: "USD",
    items: [{ description: "Pavers", lineTotal: "21.00" }],
    subtotal: "21.00",
    tax: "1.50",
    discount: "0",
    otherCharges: "0",
    total: "22.50",
    warnings: [],
  };
  await asEmployee(
    actor,
    (tx) => tx`insert into storage.objects(bucket_id,name) values('expense-receipts',${original})`,
  );
  const post = (tx, review) =>
    tx`select public.post_reviewed_expense(${receiptId},${original},${sha},${JSON.stringify(review)}::jsonb,null,'Materials',false) id`;
  await assert.rejects(
    asEmployee(actor, (tx) => post(tx, { ...reviewed, total: "300" })),
    /reconcile|mismatch/i,
  );
  assert.equal((await sql`select count(*)::int n from public.expenses`)[0].n, 0);
  const receipts = await Promise.all(
    [1, 2].map(() => asEmployee(actor, (tx) => post(tx, reviewed))),
  );
  assert.ok(receipts.every((r) => r[0].id === receiptId));
  assert.deepEqual(
    (
      await sql`select (select count(*)::int from public.expense_receipts) receipts,(select sum(amount)::text from public.expenses) dollars,(select count(*)::int from public.audit_events where action='POST_REVIEWED_EXPENSE') audits`
    )[0],
    { receipts: 1, dollars: "22.50", audits: 1 },
  );
  await assert.rejects(
    asEmployee(other, (tx) => post(tx, reviewed)),
    /Active finance permission required/,
  );
  console.log(
    "PASS receipt rollback, concurrent duplicate retry, finance isolation and single audit",
  );
  const [project] =
    await sql`insert into public.projects(project_code,name) values ('SYN-1','Synthetic allocation') returning id`;
  const splitId = "00000000-0000-4000-8000-000000000011",
    splitSha = "b".repeat(64);
  const splitPath = actor + "/" + splitId + "/" + splitSha + ".png";
  const splitReview = {
    ...reviewed,
    vendor: "Another synthetic supplier",
    receiptNumber: "SYN-2",
    items: [
      { description: "A", lineTotal: "10.00" },
      { description: "B", lineTotal: "11.00" },
    ],
  };
  const assignments = [
    { line: 0, project_id: project.id },
    { line: 1, project_id: null },
  ];
  await asEmployee(actor, async (tx) => {
    await tx`insert into public.expense_receipt_drafts(id,source_sha256,source_mime,source_size,review,attribution_chosen,category,intake_assignments) values(${splitId},${splitSha},'image/png',100,${JSON.stringify(splitReview)}::jsonb,true,'Materials',${JSON.stringify(assignments)}::jsonb)`;
    await tx`insert into storage.objects(bucket_id,name) values('expense-receipts',${splitPath})`;
  });
  const split = (revision) =>
    asEmployee(
      actor,
      (tx) =>
        tx`select public.post_reviewed_split_expense(${splitId},${splitPath},${splitSha},${JSON.stringify(splitReview)}::jsonb,'Materials',false,${JSON.stringify(assignments)}::jsonb,${revision})`,
    );
  await assert.rejects(split(1), /disabled/i);
  await sql`update public.receipt_allocation_release set enabled=true`;
  await assert.rejects(split(2), /revision|changed|stale/i);
  await Promise.all([split(1), split(1)]);
  const owner="00000000-0000-4000-8000-000000000012";
  await sql`insert into auth.users(id,email) values(${owner},'review-owner@example.invalid')`;
  await sql`insert into public.user_roles(user_id,role) values(${owner},'owner_admin')`;
  // Recovered portal operations still run through the employee's RLS role.
  const admin = "00000000-0000-4000-8000-000000000013";
  await sql`insert into auth.users(id,email) values(${admin},'admin@example.invalid')`;
  await sql`insert into public.user_roles(user_id,role) values(${admin},'admin')`;
  const permissions = () => asEmployee(admin,tx => tx`select public.is_admin() admin, public.is_owner() owner, public.can_write('crm') crm`);
  assert.deepEqual((await permissions())[0],{admin:true,owner:false,crm:true});
  await assert.rejects(asEmployee(admin,tx => tx`select public.set_user_roles(${admin},array['owner_admin']::public.app_role[])`));
  await asEmployee(admin,tx => tx`insert into public.document_templates(template_key,title,category) values('synthetic','Synthetic','operations')`);
  await sql`update public.profiles set is_active=false where id=${admin}`;
  assert.deepEqual((await permissions())[0],{admin:false,owner:false,crm:false});
  const [{id:thread}] = await asEmployee(actor,tx => tx`select public.start_direct_thread(${other}) id`);
  await asEmployee(actor,tx => tx`insert into public.team_messages(thread_id,body) values(${thread},'Synthetic note')`);
  const messages = id => asEmployee(id,tx => tx`select body from public.team_messages where thread_id=${thread}`);
  assert.equal((await messages(other))[0].body,'Synthetic note');
  assert.equal((await messages(owner)).length,0);
  await asEmployee(other,tx => tx`insert into public.work_orders(work_order_number,title) values('SYN-001','Synthetic work order')`);
  await asEmployee(actor,tx => tx`insert into public.client_share_links(token,document_type) values('synthetic-only','contract')`);
  const [{id:legacyEntry}] = await asEmployee(actor,tx => tx`select id from public.timesheet_entries where work_date='2020-02-01'`);
  const correct = () => asEmployee(actor,tx => tx`insert into public.timesheet_entries(worker_name,work_date,regular_hours,entry_kind,corrects_entry_id)
    values('Synthetic legacy worker','2020-02-01',7,'correction',${legacyEntry}) returning id`);
  const corrections = await Promise.allSettled([correct(),correct()]);
  assert.equal(corrections.filter(r => r.status==='fulfilled').length,1);
  assert.equal((await sql`select count(*)::int n from public.timesheet_entries where corrects_entry_id=${legacyEntry}`)[0].n,1);
  console.log("PASS recovered messaging isolation, work orders, templates, client share creation, timesheet lineage and active admin permissions");
  const decide=(id,status)=>asEmployee(id,tx=>tx`update public.expenses set approval_status=${status} where id=${splitId}`);
  const visible=()=>asEmployee(actor,tx=>tx`select id from public.expense_project_cost_rows where expense_id=${splitId}`);
  assert.equal((await visible()).length,0);
  await assert.rejects(decide(actor,"approved"),/Active owner approval/);
  await decide(owner,"rejected");assert.equal((await visible()).length,0);
  await decide(owner,"approved");
  assert.equal((await sql`select approved_by from public.expenses where id=${splitId}`)[0].approved_by,owner);
  const costs = await asEmployee(
    actor,
    (tx) =>
      tx`select trim_scale(amount)::text dollars,project_id from public.expense_project_cost_rows where expense_id=${splitId} order by project_id nulls last`,
  );
  assert.deepEqual(
    [...costs],
    [
      { dollars: "10.71", project_id: project.id },
      { dollars: "11.79", project_id: null },
    ],
  );
  console.log(
    "PASS gated split, stale revision and concurrent retry reconcile per-project and overhead cents",
  );
} catch (e) {
  console.error(
    "Database failure:",
    e.cause?.message ?? e.message,
    e.position ?? e.cause?.position,
    e.cause?.where ?? e.where,
  );
  process.exitCode = 1;
} finally {
  await sql.end();
}
