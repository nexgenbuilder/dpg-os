import {expect,it,vi} from "vitest";
import {provisionPilotConnection,type ConnectionRecord,type ConnectionStore,type VerifiedEmployee} from "./connections.server";
import {listPilotTools,runPilotTool,type AgentSessionDependencies} from "./agent-session.server";
import {createOperatorHandler} from "./operator-http.server";
import {createMcpHandler,MCP_PROTOCOL_VERSION} from "./mcp-http.server";
import type {BusinessOperationContext} from "./context.server";
import {OPERATION_METADATA} from "./metadata";
import {allowedEmployeeOperations} from "./employee-packs";

async function fixture(options:{roles?:readonly string[];scopes?:readonly string[];taskActionsEnabled?:boolean}={}){
 let row:ConnectionRecord|null=null;
 let actor:VerifiedEmployee|null={userId:"employee",roles:options.roles??["field"],active:true};
 const store:ConnectionStore={
  create:async r=>{row=r;},findByCredentialId:async id=>row?.credential.id===id?row:null,
  findByConnectionId:async id=>row?.connection.id===id?row.connection:null,
  revoke:async()=>false,rotate:async()=>false,
 };
 const issued=await provisionPilotConnection(store,actor,{provider:"other",label:"Fixture",scopes:options.scopes??["work.read","crm.read","finance.read","projects.read"],expiresAt:Date.now()+60000},Date.now(),true);
 const query=vi.fn();
 const rows=[{id:"t1",title:"Personal field work",assigned_to:"employee",status:"OPEN",priority:"HIGH",due_at:null,related_type:"project",related_id:"project",related_label:"Patio"}];
 const chain={select:()=>chain,eq:(field:string,value:string)=>{expect(field).toBe("assigned_to");expect(value).toBe("employee");return chain;},in:()=>chain,order:()=>chain,range:async()=>({data:rows,count:1,error:null})};
 query.mockImplementation((table:string)=>{expect(table).toBe("tasks");return chain;});
 const audit=vi.fn(async()=>{});
 const deps:AgentSessionDependencies={
  store,employeeLookup:async()=>actor,employeeContext:async()=>actor?{userId:actor.userId,roles:[...actor.roles],isAdmin:false,supabase:{from:query}} as unknown as BusinessOperationContext:null,
  audit,reserveRequest:async()=>true,reviewedTools:["my_work_summary","my_communication_brief","business_snapshot","create_task"],teamMode:true,taskActionsEnabled:options.taskActionsEnabled === true
 };
 const op=createOperatorHandler({sessions:deps,allowRequest:async()=>true});
 const mcp=createMcpHandler({allowedOrigins:["https://fixture.invalid"],allowRequest:async()=>true,list:t=>listPilotTools(deps,t),call:(t,n,i)=>runPilotTool(deps,t,n,i)});
 const headers={authorization:"Bearer "+issued.token,"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":MCP_PROTOCOL_VERSION};
 return {deps,token:issued.token,query,audit,connection:issued.connection,revoke:()=>{if(row)row={...row,connection:{...row.connection,status:"revoked"},credential:{...row.credential,revokedAt:Date.now()}};},setActor:(a:VerifiedEmployee|null)=>{actor=a;},operator:(path:string,payload?:object)=>op(new Request("https://fixture.invalid"+path,{method:payload?"POST":"GET",headers,...(payload?{body:JSON.stringify(payload)}:{})})),mcp:(method:string,params?:object)=>mcp(new Request("https://fixture.invalid/api/mcp",{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})}))};
}
it("external Operator and MCP expose the same employee-scoped tools and execute a real shared read",async()=>{
 const f=await fixture();
 const a=await f.operator("/api/agent/v1/tools");expect(a.status).toBe(200);
 const names=(await a.json()).tools.map((t:{name:string})=>t.name).sort();
 expect(names).toEqual(["my_communication_brief","my_work_summary"]);
 const m=await f.mcp("tools/list");expect((await m.json()).result.tools.map((t:{name:string})=>t.name).sort()).toEqual(names);
 const r=await f.operator("/api/agent/v1/execute",{name:"my_work_summary",input:{}});
 expect(r.status).toBe(200);expect(await r.json()).toMatchObject({status:"completed",result:{open:1}});
 const b=await f.mcp("tools/call",{name:"my_work_summary",arguments:{}});
 const result=await b.json();expect(result.result.isError).toBe(false);expect(JSON.parse(result.result.content[0].text)).toMatchObject({status:"completed",result:{open:1}});
 expect(f.audit).toHaveBeenCalledTimes(4);
});
it("denies out-of-pack tools, approval writes, injected identity and disabled enrollment",async()=>{
 const f=await fixture();
 for(const [name,input] of [["business_snapshot",{}],["create_task",{}],["my_work_summary",{employeeId:"another"}]] as const){
  const r=await f.operator("/api/agent/v1/execute",{name,input});
  expect([400,403]).toContain(r.status);
 }
 expect(f.query).not.toHaveBeenCalled();
 f.setActor(null);expect((await f.operator("/api/agent/v1/tools")).status).toBe(401);
});
it("keeps owner-only mode and rejects unknown role policy names",async()=>{
 const f=await fixture();
 expect(await listPilotTools({...f.deps,teamMode:false},f.token)).toBeNull();
 expect(allowedEmployeeOperations(["owner_admin"]).sort()).toEqual(Object.keys(OPERATION_METADATA).sort());
});

it("authorizes operations only through a role shared by delegated and current identity",async()=>{
 const f=await fixture();
 // Both role sets independently allow sales_pipeline, but their only common
 // role is field, which has no CRM pipeline capability.
 f.setActor({userId:"employee",roles:["field","business_development"],active:true});
 const original=f.deps.employeeContext;
 f.deps.employeeContext=async(employeeId,connectionId)=>{
  const ctx=await original(employeeId,connectionId);
  return ctx?{...ctx,roles:["field","sales_rep"]}:null;
 };
 f.deps.reviewedTools=[...f.deps.reviewedTools,"sales_pipeline"];
 const operator=await f.operator("/api/agent/v1/tools");
 expect(operator.status).toBe(200);
 const names=(await operator.json()).tools.map((t:{name:string})=>t.name).sort();
 expect(names).toEqual(["my_communication_brief","my_work_summary"]);
 const mcp=await f.mcp("tools/list");
 expect((await mcp.json()).result.tools.map((t:{name:string})=>t.name).sort()).toEqual(names);
 const denied=await f.operator("/api/agent/v1/execute",{name:"sales_pipeline",input:{}});
 expect(denied.status).toBe(403);
 expect(f.query).not.toHaveBeenCalled();
});

type RequestFixtureRow={id:string;employee_id:string;connection_id:string;connection_revision:number;title:string;description:string;priority:string;due_at:string;status:string;expires_at:string};
function installTaskStorage(f:Awaited<ReturnType<typeof fixture>>){
 const records=new Map<string,RequestFixtureRow>();
 const insert=vi.fn(async (input:Omit<RequestFixtureRow,"status"|"expires_at">)=>{
  if(records.has(input.id))return {error:{code:"23505"}};
  records.set(input.id,{...input,status:"PENDING",expires_at:new Date(Date.now()+900000).toISOString()});
  return {error:null};
 });
 f.query.mockImplementation((table:string)=>{
  // An external task tool must never access or insert into the business tasks table.
  expect(table).toBe("agent_task_requests");
  const filters=new Map<string,unknown>();
  const chain={select:()=>chain,eq:(key:string,value:unknown)=>{filters.set(key,value);return chain;},
   maybeSingle:async()=>({data:[...records.values()].find(r=>[...filters].every(([key,value])=>r[key as keyof RequestFixtureRow]===value))??null,error:null}),insert};
  return chain;
 });
 return {records,insert};
}
const requestId="00000000-0000-4000-8000-000000000042";
const makeProposal=()=>({request_id:requestId,title:"Confirm supplier delivery",description:"Request updated arrival date",priority:"HIGH",due_at:new Date(Date.now()+86400000).toISOString()});
it("discovers the same approval-gated external action tools through both transports and retries safely",async()=>{
 const f=await fixture({roles:["sales_rep"],scopes:["work.read","work.propose"],taskActionsEnabled:true});
 const db=installTaskStorage(f);
 const tools=(await (await f.operator("/api/agent/v1/tools")).json()).tools as {name:string}[];
 const names=tools.map(t=>t.name).sort();
 expect(names).toContain("propose_create_task");
 expect(names).toContain("get_task_request");
 expect(names).not.toContain("create_task");
 const mcp=await (await f.mcp("tools/list")).json();
 expect(mcp.result.tools.map((t:{name:string})=>t.name).sort()).toEqual(names);
 expect(mcp.result.tools.find((t:{name:string})=>t.name==="propose_create_task").annotations.readOnlyHint).toBe(false);
 const input=makeProposal();
 const first=await f.operator("/api/agent/v1/execute",{name:"propose_create_task",input});
 expect(first.status).toBe(200);
 expect(await first.json()).toMatchObject({status:"completed",result:{requestId,status:"PENDING",taskId:null}});
 const retry=await (await f.mcp("tools/call",{name:"propose_create_task",arguments:input})).json();
 expect(retry.result.isError).toBe(false);
 expect(JSON.parse(retry.result.content[0].text)).toMatchObject({status:"completed",result:{requestId,status:"PENDING",taskId:null}});
 expect(db.insert).toHaveBeenCalledTimes(1);
 expect(db.records.size).toBe(1);
 const conflict=await f.operator("/api/agent/v1/execute",{name:"propose_create_task",input:{...input,title:"Different task"}});
 expect(conflict.status).toBe(400);
 expect(db.records.get(requestId)?.title).toBe(input.title);
 const status=await f.operator("/api/agent/v1/execute",{name:"get_task_request",input:{request_id:requestId}});
 expect(await status.json()).toMatchObject({status:"completed",result:{requestId,status:"PENDING",taskId:null}});
 const direct=await f.operator("/api/agent/v1/execute",{name:"create_task",input:{}});
 expect(direct.status).toBe(403);
 f.revoke();
 expect((await f.operator("/api/agent/v1/execute",{name:"get_task_request",input:{request_id:requestId}})).status).toBe(401);
 expect((await f.operator("/api/agent/v1/execute",{name:"propose_create_task",input})).status).toBe(401);
 expect(db.insert).toHaveBeenCalledTimes(1);
});
it("requires activation, proposal scope and employee task permission before touching storage",async()=>{
 for(const options of [
  {roles:["sales_rep"],scopes:["work.propose"],taskActionsEnabled:false},
  {roles:["sales_rep"],scopes:["work.read"],taskActionsEnabled:true},
  {roles:["field"],scopes:["work.propose"],taskActionsEnabled:true},
 ]){
  const f=await fixture(options);
  const tools=(await (await f.operator("/api/agent/v1/tools")).json()).tools as {name:string}[];
  expect(tools.map(t=>t.name)).not.toContain("propose_create_task");
  expect((await f.operator("/api/agent/v1/execute",{name:"propose_create_task",input:makeProposal()})).status).toBe(403);
  expect(f.query).not.toHaveBeenCalled();
 }
});
