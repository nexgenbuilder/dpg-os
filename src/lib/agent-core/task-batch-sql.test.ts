import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

// Disposable in-memory PostgreSQL. Never connect to staging or production.
// The auth helper is a fixture; production identity/RLS still needs an integration test.
const key="11111111-1111-4111-8111-111111111111";
const actor="22222222-2222-4222-8222-222222222222";
const connection="33333333-3333-4333-8333-333333333333";
const project="44444444-4444-4444-8444-444444444444";
const liveProject="55555555-5555-4555-8555-555555555555";
const execution="66666666-6666-4666-8666-666666666666";
const retry="77777777-7777-4777-8777-777777777777";
const sql=readFileSync(new URL("../../../docs/agent-os/task-batch-workflow.sql",import.meta.url),"utf8");
const fixture=`
CREATE SCHEMA dpg_agent_private;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE dpg_agent_metadata;
CREATE TYPE public.priority_level AS ENUM ('LOW','MEDIUM','HIGH','URGENT');
CREATE TABLE public.projects(id uuid PRIMARY KEY, name text, project_code text);
CREATE TABLE public.opportunities(id uuid PRIMARY KEY, name text, opportunity_code text);
CREATE TABLE public.tasks(id uuid PRIMARY KEY,title text NOT NULL,description text,assigned_to uuid,created_by uuid,due_at timestamptz,priority public.priority_level,status text,related_type text,related_id uuid,related_label text);
CREATE TABLE dpg_agent_private.credentials(id uuid PRIMARY KEY,connection_id uuid);
CREATE TABLE dpg_agent_private.fixture_grants(id uuid PRIMARY KEY,actor uuid,digest text,scopes text[]);
CREATE TABLE dpg_agent_private.execution_events(execution_id uuid,connection_id uuid,employee_id uuid,operation text,phase text);
CREATE TABLE dpg_agent_private.rehearsal_command_receipts(connection_id uuid,request_id text,execution_id uuid,employee_id uuid,operation text,input jsonb,result jsonb,PRIMARY KEY(connection_id,request_id));
CREATE FUNCTION dpg_agent_private.rehearsal_actor(p_key uuid,p_digest text,p_scopes text[]) RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT actor FROM dpg_agent_private.fixture_grants WHERE id=p_key AND digest=p_digest AND scopes @> p_scopes
$$;
INSERT INTO public.projects VALUES ('${project}','Demo project','DEMO-P-01'),('${liveProject}','Non-demo project','LIVE-01');
INSERT INTO dpg_agent_private.credentials VALUES ('${key}','${connection}');
INSERT INTO dpg_agent_private.fixture_grants VALUES ('${key}','${actor}','fixture-digest',ARRAY['work.read','work.write','projects.read']);
INSERT INTO dpg_agent_private.execution_events VALUES ('${execution}','${connection}','${actor}','create_task_batch','started'),('${retry}','${connection}','${actor}','create_task_batch','started');
`;
describe("Atomic task batch SQL in a disposable database",()=>{
 let db:PGlite;
 beforeEach(async()=>{db=new PGlite();await db.exec(fixture);await db.exec(sql);},30000);
 afterEach(async()=>{await db?.close();});
 const plan=()=>({related_type:"project",related_id:project,request_id:"fixture-batch-001",tasks:[
  {title:"Review scope",description:"Check the drawing",priority:"HIGH",due_at:new Date(Date.now()+86400000).toISOString().replace(/\.\d{3}Z$/,"Z")},
  {title:"Confirm materials",description:"Check quantities",priority:"MEDIUM",due_at:new Date(Date.now()+172800000).toISOString().replace(/\.\d{3}Z$/,"Z")}
 ]});
 async function run(input:unknown,call=execution,digest="fixture-digest"){
  const result=await db.query<{payload:any}>("select dpg_agent_private.create_rehearsal_task_batch($1::uuid,$2,$3::uuid,$4::jsonb) as payload",[key,digest,call,JSON.stringify(input)]);
  return result.rows[0]?.payload;
 }
 async function counts(){
  const r=await db.query<{tasks:number;receipts:number}>("select (select count(*)::int from public.tasks) as tasks,(select count(*)::int from dpg_agent_private.rehearsal_command_receipts) as receipts");
  return r.rows[0];
 }
 it("creates the complete linked plan once, then replays the same durable receipt",async()=>{
  const input=plan();const result=await run(input);
  expect(result).toMatchObject({created_count:2,related_id:project,original_execution_id:execution,portal_path:"/os/tasks"});
  expect(result.tasks.every((t:any)=>t.assigned_to===actor&&t.status==="OPEN")).toBe(true);
  expect(await run(input,retry)).toMatchObject({...result,replayed:true});
  expect(await counts()).toEqual({tasks:2,receipts:1});
  await expect(run({...input,tasks:[{...input.tasks[0],title:"Changed"}]},retry)).rejects.toThrow(/different input/);
  expect(await counts()).toEqual({tasks:2,receipts:1});
 },30000);
 it("rolls back even the first valid insert if a later task is invalid",async()=>{
  const input=plan();input.tasks[1]!.priority="INVALID";
  await expect(run(input)).rejects.toThrow(/Invalid priority/);
  expect(await counts()).toEqual({tasks:0,receipts:0});
 },30000);
 it("rejects non-demo targets, missing audit and oversized batches without writes",async()=>{
  const input=plan();
  await expect(run({...input,related_id:liveProject})).rejects.toThrow(/fictional/);
  await expect(run(input,"88888888-8888-4888-8888-888888888888")).rejects.toThrow(/Missing execution audit/);
  await expect(run({...input,tasks:Array(11).fill(input.tasks[0])})).rejects.toThrow(/1 to 10/);
  expect(await counts()).toEqual({tasks:0,receipts:0});
 },30000);
 it("fails closed on invalid credentials and missing write or linked-record scope",async()=>{
  const input=plan();
  expect(await run(input,execution,"wrong-digest")).toBeNull();
  await db.exec("update dpg_agent_private.fixture_grants set scopes=ARRAY['work.read','projects.read']");
  expect(await run(input)).toBeNull();
  await db.exec("update dpg_agent_private.fixture_grants set scopes=ARRAY['work.read','work.write']");
  expect(await run(input)).toBeNull();
  expect(await counts()).toEqual({tasks:0,receipts:0});
 },30000);
 it("does not grant direct function execution to ordinary API users",async()=>{
  const result=await db.query<{metadata:boolean;authenticated:boolean;anon:boolean}>(`select
   has_function_privilege('dpg_agent_metadata','dpg_agent_private.create_rehearsal_task_batch(uuid,text,uuid,jsonb)','EXECUTE') as metadata,
   has_function_privilege('authenticated','dpg_agent_private.create_rehearsal_task_batch(uuid,text,uuid,jsonb)','EXECUTE') as authenticated,
   has_function_privilege('anon','dpg_agent_private.create_rehearsal_task_batch(uuid,text,uuid,jsonb)','EXECUTE') as anon`);
  expect(result.rows[0]).toEqual({metadata:true,authenticated:false,anon:false});
 },30000);
});
