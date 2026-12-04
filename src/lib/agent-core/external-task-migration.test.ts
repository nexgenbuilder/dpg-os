import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import {beforeEach,afterEach,expect,it} from "vitest";
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const employee=id(1),other=id(2),connection=id(3),request=id(4);
let pg:PGlite;
async function asUser(user:string,aal="aal2"){
 await pg.exec("reset role; set role authenticated;");
 await pg.query("select set_config('request.jwt.claim.sub',$1,false),set_config('fixture.aal',$2,false)",[user,aal]);
}
beforeEach(async()=>{
 pg=new PGlite();
 await pg.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE dpg_agent_metadata;
 CREATE SCHEMA auth; CREATE SCHEMA dpg_agent_private;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('aal',current_setting('fixture.aal',true))$$;
 CREATE TYPE public.priority_level AS ENUM('LOW','MEDIUM','HIGH','URGENT');
 CREATE TABLE public.profiles(id uuid PRIMARY KEY,is_active boolean NOT NULL);
 CREATE FUNCTION public.can_write(text) RETURNS boolean LANGUAGE sql STABLE AS $$SELECT $1='work' AND auth.uid() IS NOT NULL$$;
 CREATE TABLE dpg_agent_private.connections(id uuid,employee_id uuid,revision integer NOT NULL DEFAULT 1,status text NOT NULL DEFAULT 'active',scopes text[] NOT NULL DEFAULT ARRAY['work.propose'],expires_at timestamptz NOT NULL DEFAULT now()+interval '1 day',PRIMARY KEY(id,employee_id));
 CREATE TABLE dpg_agent_private.credentials(id uuid PRIMARY KEY,connection_id uuid NOT NULL,revoked_at timestamptz,expires_at timestamptz NOT NULL DEFAULT now()+interval '1 day');
 REVOKE ALL ON SCHEMA dpg_agent_private FROM PUBLIC,anon,authenticated;
 CREATE TABLE public.tasks(id uuid PRIMARY KEY,title text,description text,priority public.priority_level,due_at timestamptz,task_type text,status text,assigned_to uuid,created_by uuid);
 CREATE TABLE public.audit_events(actor_id uuid,action text,record_type text,record_id uuid,record_label text,new_value text);
 GRANT USAGE ON SCHEMA auth TO authenticated;
 GRANT SELECT ON public.profiles TO authenticated;
 GRANT SELECT,INSERT ON public.tasks,public.audit_events TO authenticated;
 INSERT INTO public.profiles VALUES('${employee}',true),('${other}',true);
 INSERT INTO dpg_agent_private.connections(id,employee_id) VALUES('${connection}','${employee}');
 INSERT INTO dpg_agent_private.credentials(id,connection_id) VALUES('${id(5)}','${connection}');
 `);
 await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0044_external_task_requests.sql",import.meta.url),"utf8"));
 await asUser(employee);
},30000);
afterEach(async()=>{await pg?.close();});
const propose=()=>pg.query("insert into public.agent_task_requests(id,employee_id,connection_id,connection_revision,title,description,priority,due_at,status) values($1,$2,$3,1,'Call supplier','Confirm delivery','HIGH',now()+interval '1 day','APPROVED')",[request,employee,connection]);
const decide=(status:string)=>pg.query("update public.agent_task_requests set status=$1 where id=$2 returning status",[status,request]);
const counts=async()=>(await pg.query<{tasks:number;audits:number}>("select (select count(*)::int from public.tasks) tasks,(select count(*)::int from public.audit_events) audits")).rows[0];
it("forces new requests pending and atomically creates the exact self-assigned task once",async()=>{
 await propose();expect(await counts()).toEqual({tasks:0,audits:0});
 expect((await pg.query("select status from public.agent_task_requests")).rows).toEqual([{status:"PENDING"}]);
 await expect(propose()).rejects.toThrow();
 await expect(pg.exec("update public.agent_task_requests set title='Changed'")).rejects.toThrow();
 await decide("APPROVED");expect(await counts()).toEqual({tasks:1,audits:1});
 expect((await pg.query("select id,title,assigned_to,created_by,status from public.tasks")).rows).toEqual([{id:request,title:"Call supplier",assigned_to:employee,created_by:employee,status:"OPEN"}]);
 await expect(decide("APPROVED")).rejects.toThrow();
 expect(await counts()).toEqual({tasks:1,audits:1});
});
it("rejects cross-employee and AAL1 decisions",async()=>{
 await propose();await asUser(other);
 expect((await pg.query("select * from public.agent_task_requests")).rows).toHaveLength(0);
 expect((await decide("APPROVED")).rows).toHaveLength(0);
 await asUser(employee,"aal1");expect((await decide("APPROVED")).rows).toHaveLength(0);
 expect(await counts()).toEqual({tasks:0,audits:0});
});
it("rejects without task creation and rolls back a failed audit",async()=>{
 await propose();
 await pg.exec("reset role; revoke insert on public.audit_events from authenticated;");
 await asUser(employee);await expect(decide("APPROVED")).rejects.toThrow();
 expect(await counts()).toEqual({tasks:0,audits:0});
 await pg.exec("reset role; grant insert on public.audit_events to authenticated;");
 await asUser(employee);await decide("REJECTED");
 expect(await counts()).toEqual({tasks:0,audits:1});
});
it("blocks expired requests",async()=>{
 await propose();
 await pg.exec("reset role; alter table public.agent_task_requests disable trigger user; update public.agent_task_requests set expires_at=now()-interval '1 minute'; alter table public.agent_task_requests enable trigger user;");
 await asUser(employee);await expect(decide("APPROVED")).rejects.toThrow();
 expect(await counts()).toEqual({tasks:0,audits:0});
});

it.each([
 ["revocation","update dpg_agent_private.connections set status='revoked',revision=revision+1"],
 ["rotation","update dpg_agent_private.connections set revision=revision+1"],
 ["removed scope","update dpg_agent_private.connections set scopes=ARRAY['work.read']"],
 ["expired connection","update dpg_agent_private.connections set expires_at=now()-interval '1 minute'"],
 ["revoked credential","update dpg_agent_private.credentials set revoked_at=now()"],
 ["expired credential","update dpg_agent_private.credentials set expires_at=now()-interval '1 minute'"],
])("blocks direct approval and new proposals after %s",async(_label,mutation)=>{
 await propose();
 await pg.exec("reset role; "+mutation+";");
 await asUser(employee);
 await expect(decide("APPROVED")).rejects.toThrow();
 expect(await counts()).toEqual({tasks:0,audits:0});
 expect((await pg.query("select status from public.agent_task_requests")).rows).toEqual([{status:"PENDING"}]);
 await expect(pg.query("insert into public.agent_task_requests(id,employee_id,connection_id,connection_revision,title,description,priority,due_at) values($1,$2,$3,1,'New task','','HIGH',now()+interval '1 day')",[id(6),employee,connection])).rejects.toThrow();
});
it("does not grant employees direct private metadata access",async()=>{
 await expect(pg.exec("select * from dpg_agent_private.connections")).rejects.toThrow();
 await expect(pg.exec("select * from dpg_agent_private.credentials")).rejects.toThrow();
 await expect(pg.exec("select dpg_agent_private.lock_agent_task_connection()")).rejects.toThrow();
 await propose();
 await decide("APPROVED");
 expect(await counts()).toEqual({tasks:1,audits:1});
});
