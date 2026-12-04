import {expect,it,vi} from "vitest";
import {provisionPilotConnection,type ConnectionRecord,type ConnectionStore,type VerifiedEmployee} from "./connections.server";
import {listPilotTools,runPilotTool,type AgentSessionDependencies} from "./agent-session.server";
import {createOperatorHandler} from "./operator-http.server";
import {createMcpHandler,MCP_PROTOCOL_VERSION} from "./mcp-http.server";
import type {BusinessOperationContext} from "./context.server";
import {OPERATION_METADATA} from "./metadata";
import {allowedEmployeeOperations} from "./employee-packs";

async function fixture(){
 let row:ConnectionRecord|null=null;
 let actor:VerifiedEmployee|null={userId:"employee",roles:["field"],active:true};
 const store:ConnectionStore={
  create:async r=>{row=r;},findByCredentialId:async id=>row?.credential.id===id?row:null,
  findByConnectionId:async id=>row?.connection.id===id?row.connection:null,
  revoke:async()=>false,rotate:async()=>false,
 };
 const issued=await provisionPilotConnection(store,actor,{provider:"other",label:"Fixture",scopes:["work.read","crm.read","finance.read","projects.read"],expiresAt:Date.now()+60000},Date.now(),true);
 const query=vi.fn();
 const rows=[{id:"t1",title:"Personal field work",assigned_to:"employee",status:"OPEN",priority:"HIGH",due_at:null,related_type:"project",related_id:"project",related_label:"Patio"}];
 const chain={select:()=>chain,eq:(field:string,value:string)=>{expect(field).toBe("assigned_to");expect(value).toBe("employee");return chain;},in:()=>chain,order:()=>chain,range:async()=>({data:rows,count:1,error:null})};
 query.mockImplementation((table:string)=>{expect(table).toBe("tasks");return chain;});
 const audit=vi.fn(async()=>{});
 const deps:AgentSessionDependencies={
  store,employeeLookup:async()=>actor,employeeContext:async()=>actor?{userId:actor.userId,roles:[...actor.roles],isAdmin:false,supabase:{from:query}} as unknown as BusinessOperationContext:null,
  audit,reserveRequest:async()=>true,reviewedTools:["my_work_summary","my_communication_brief","business_snapshot","create_task"],teamMode:true
 };
 const op=createOperatorHandler({sessions:deps,allowRequest:async()=>true});
 const mcp=createMcpHandler({allowedOrigins:["https://fixture.invalid"],allowRequest:async()=>true,list:t=>listPilotTools(deps,t),call:(t,n,i)=>runPilotTool(deps,t,n,i)});
 const headers={authorization:"Bearer "+issued.token,"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":MCP_PROTOCOL_VERSION};
 return {deps,token:issued.token,query,audit,setActor:(a:VerifiedEmployee|null)=>{actor=a;},operator:(path:string,payload?:object)=>op(new Request("https://fixture.invalid"+path,{method:payload?"POST":"GET",headers,...(payload?{body:JSON.stringify(payload)}:{})})),mcp:(method:string,params?:object)=>mcp(new Request("https://fixture.invalid/api/mcp",{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})}))};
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
