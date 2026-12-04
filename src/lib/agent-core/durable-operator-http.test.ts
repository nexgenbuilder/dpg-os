import {describe,it,expect,vi} from "vitest";
import {createDurableOperatorHandler} from "./durable-operator-http.server";
import {DURABLE_OPERATOR_PATHS as paths} from "./durable-operator-contract";
import {randomUUID,randomBytes} from "node:crypto";
const secret=(kind:string)=>"dpg_"+kind+"_v1."+randomUUID()+"."+randomBytes(32).toString("base64url");
function fixture(){
 const grant={connectionId:"connection",employeeId:"employee",securityRevision:1,scopes:["work.read"],issuedAt:Date.now(),expiresAt:Date.now()+300000};
 let access=secret("access"),refresh=secret("refresh"),generation=1,active=true;
 const deps={
  allowedOrigins:["https://fixture.invalid"],allowRequest:vi.fn(async()=>true),reviewedTools:["my_work_summary"],
  authenticate:vi.fn(async(token:unknown)=>active&&token===access?grant:null),
  refresh:vi.fn(async(token:unknown)=>{if(!active||token!==refresh)return null;access=secret("access");refresh=secret("refresh");return {accessToken:access,refreshToken:refresh,generation:++generation,expiresAt:grant.expiresAt,lease:grant};}),
  readWork:vi.fn(async()=>({status:"completed",result:{open:1}})),
  reserveRequest:vi.fn(async()=>true),recordContact:vi.fn(async()=>{})
 };
 const handler=createDurableOperatorHandler(deps);
 const request=(path:string,token:string,body?:unknown,origin?:string)=>handler(new Request("https://fixture.invalid"+path,{method:body===undefined?"GET":"POST",headers:{authorization:"Bearer "+token,...(body===undefined?{}:{"content-type":"application/json"}),...(origin?{origin}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {deps,request,tokens:()=>({access,refresh}),revoke:()=>{active=false;}};
}
describe("durable Operator transport",()=>{
 it("discovers, executes, renews, rejects stale access and disconnects",async()=>{
  const f=fixture(),first=f.tokens();
  const list=await f.request(paths.tools,first.access);
  expect(list.status).toBe(200);
  expect((await list.json()).tools.map((t:{name:string})=>t.name)).toEqual(["my_work_summary"]);
  expect(await (await f.request(paths.execute,first.access,{name:"my_work_summary",input:{}})).json()).toMatchObject({result:{open:1}});
  const renewed=await f.request(paths.refresh,first.refresh,{});
  expect(renewed.status).toBe(200);
  expect(renewed.headers.get("cache-control")).toBe("no-store");
  const pair=await renewed.json();
  expect(pair).toMatchObject({generation:2,accessToken:f.tokens().access,refreshToken:f.tokens().refresh});
  expect(pair).not.toHaveProperty("lease");
  expect((await f.request(paths.tools,first.access)).status).toBe(401);
  expect((await f.request(paths.tools,pair.accessToken)).status).toBe(200);
  f.revoke();
  expect((await f.request(paths.refresh,pair.refreshToken,{})).status).toBe(401);
  expect((await f.request(paths.execute,pair.accessToken,{name:"my_work_summary",input:{}})).status).toBe(401);
 });
 it("suppresses a completed read when contact recording observes a concurrent disconnect",async()=>{
  const f=fixture();
  f.deps.recordContact.mockImplementationOnce(async()=>{f.revoke();});
  const response=await f.request(paths.execute,f.tokens().access,{name:"my_work_summary",input:{}});
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({error:{code:"CONNECTION_UNAVAILABLE"}});
  expect(f.deps.readWork).toHaveBeenCalledTimes(1);
 });
 it("denies wrong credential type, unreviewed writes, identity input, origins and request budget",async()=>{
  const f=fixture(),{access,refresh}=f.tokens();
  expect((await f.request(paths.tools,refresh)).status).toBe(401);
  expect((await f.request(paths.refresh,access,{})).status).toBe(401);
  expect((await f.request(paths.refresh,refresh,{employeeId:"other"})).status).toBe(400);
  expect((await f.request(paths.execute,access,{name:"create_task",input:{}})).status).toBe(403);
  expect((await f.request(paths.execute,access,{name:"my_work_summary",input:{employeeId:"other"}})).status).toBe(400);
  expect((await f.request(paths.tools,access,undefined,"https://evil.invalid")).status).toBe(403);
  f.deps.reserveRequest.mockResolvedValue(false);
  expect((await f.request(paths.tools,access)).status).toBe(429);
  expect(f.deps.refresh).not.toHaveBeenCalled();
  expect(f.deps.readWork).not.toHaveBeenCalled();
 });
});
