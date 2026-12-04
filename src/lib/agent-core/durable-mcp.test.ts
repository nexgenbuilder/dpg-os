import {describe,it,expect,vi} from "vitest";
import {randomUUID,randomBytes} from "node:crypto";
import {createDurableMcpHandler} from "./durable-mcp.server";
import {createDurableOperatorHandler} from "./durable-operator-http.server";
import {MCP_PROTOCOL_VERSION} from "./mcp-http.server";
import {DURABLE_MCP_PATH,DURABLE_OPERATOR_PATHS} from "./durable-operator-contract";
const token=(kind:string)=>"dpg_"+kind+"_v1."+randomUUID()+"."+randomBytes(32).toString("base64url");
function fixture(){
 let access=token("access"),refresh=token("refresh"),active=true;
 const grant={connectionId:"connection",employeeId:"employee",securityRevision:1,scopes:["work.read"],issuedAt:Date.now(),expiresAt:Date.now()+300000};
 const deps={
  allowedOrigins:["https://fixture.invalid"],allowRequest:vi.fn(async()=>true),reviewedTools:["my_work_summary"],
  authenticate:vi.fn(async(t:unknown)=>active&&t===access?grant:null),
  refresh:vi.fn(async(t:unknown)=>{if(!active||t!==refresh)return null;access=token("access");refresh=token("refresh");return {accessToken:access,refreshToken:refresh,expiresAt:grant.expiresAt,generation:2,lease:grant};}),
  readWork:vi.fn(async()=>({status:"completed",result:{open:1}})),
  reserveRequest:vi.fn(async()=>true),recordContact:vi.fn(async()=>{})
 };
 const mcp=createDurableMcpHandler(deps),operator=createDurableOperatorHandler(deps);
 const call=(t:string,method:string,params?:object)=>mcp(new Request("https://fixture.invalid"+DURABLE_MCP_PATH,{method:"POST",headers:{authorization:"Bearer "+t,accept:"application/json, text/event-stream","content-type":"application/json","mcp-protocol-version":MCP_PROTOCOL_VERSION},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})}));
 const renew=(t:string)=>operator(new Request("https://fixture.invalid"+DURABLE_OPERATOR_PATHS.refresh,{method:"POST",headers:{authorization:"Bearer "+t,"content-type":"application/json"},body:"{}"}));
 return {deps,call,renew,tokens:()=>({access,refresh}),disconnect:()=>{active=false;}};
}
describe("renewable bearer MCP",()=>{
 it("shares the same credential lifecycle with Operator v2",async()=>{
  const f=fixture(),first=f.tokens();
  const init=await f.call(first.access,"initialize",{protocolVersion:MCP_PROTOCOL_VERSION,capabilities:{},clientInfo:{name:"fixture",version:"1"}});
  expect((await init.json()).result.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
  const list=await f.call(first.access,"tools/list");
  expect((await list.json()).result.tools).toMatchObject([{name:"my_work_summary",annotations:{readOnlyHint:true}}]);
  const read=await f.call(first.access,"tools/call",{name:"my_work_summary",arguments:{}});
  const result=(await read.json()).result;
  expect(result.isError).toBe(false);
  expect(JSON.parse(result.content[0].text)).toMatchObject({result:{open:1}});
  expect(f.deps.allowRequest).toHaveBeenCalledTimes(3);
  expect(f.deps.reserveRequest).toHaveBeenCalledTimes(3);
  const pair=await (await f.renew(first.refresh)).json();
  expect((await f.call(first.access,"tools/list")).status).toBe(401);
  expect((await f.call(pair.accessToken,"tools/list")).status).toBe(200);
  f.disconnect();
  expect((await f.call(pair.accessToken,"tools/list")).status).toBe(401);
  expect((await f.renew(pair.refreshToken)).status).toBe(401);
 });
 it("rejects refresh tokens at the resource, unreviewed writes and injected identity",async()=>{
  const f=fixture(),{access,refresh}=f.tokens();
  expect((await f.call(refresh,"tools/list")).status).toBe(401);
  for(const params of [{name:"create_task",arguments:{}},{name:"my_work_summary",arguments:{employeeId:"other"}}]){
   const res=await f.call(access,"tools/call",params);
   expect((await res.json()).result.isError).toBe(true);
  }
  expect(f.deps.readWork).not.toHaveBeenCalled();
 });
});
