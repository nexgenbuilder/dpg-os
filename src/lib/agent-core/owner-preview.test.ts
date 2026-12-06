import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {externalReadsVerified,externalTaskRequestsVerified,streamlinedOwnerPilot} from "./pilot-gates.server";
import {createOwnerPreviewRegistry} from "./owner-preview.server";
import {createAgentCredential} from "./credentials.server";
import {createPrivateOwnerSessionVerifier} from "./platform-session.server";
import {discoverGrantedReads} from "./executor.server";
import type {MetadataSql} from "./persistence.server";

const ref="x".repeat(20), owner="11111111-1111-4111-8111-111111111111", connectionId="22222222-2222-4222-8222-222222222222";
const sessionId="33333333-3333-4333-8333-333333333333";
const names=["business_snapshot","sales_pipeline","project_financials"];
beforeEach(()=>{
 for(const [key,value] of Object.entries({
 VERCEL_ENV:"preview",DPG_AGENT_PROJECT_REF:ref,DPG_AGENT_STAGING_PROJECT_REF:ref,DPG_AGENT_PRODUCTION_PROJECT_REF:"y".repeat(20),
 DPG_AGENT_PILOT_MODE:"owner-pilot",DPG_AGENT_OWNER_SETUP_MODE:"streamlined",DPG_AGENT_EXTERNAL_READS:"",
 DPG_AGENT_EXTERNAL_TASK_REQUESTS:"authorization-verified"
 }))vi.stubEnv(key,value);
});
afterEach(()=>vi.unstubAllEnvs());
describe("Independent streamlined owner pilot",()=>{
 it("enables only preview owner reads and keeps action requests disabled",()=>{
  expect(streamlinedOwnerPilot()).toBe(true);
  expect(externalReadsVerified()).toBe(true);
  expect(externalTaskRequestsVerified()).toBe(false);
  vi.stubEnv("VERCEL_ENV","production");
  expect(streamlinedOwnerPilot()).toBe(false);
  expect(externalReadsVerified()).toBe(false);
 });
 it.each([["DPG_AGENT_OWNER_SETUP_MODE",""],["DPG_AGENT_PILOT_MODE","employee-pilot"],["DPG_AGENT_STAGING_PROJECT_REF","z".repeat(20)],["DPG_AGENT_PRODUCTION_PROJECT_REF",ref]])("fails closed for %s=%s",(key,value)=>{
  vi.stubEnv(key,value);
  expect(streamlinedOwnerPilot()).toBe(false);
 });
 it("uses the active-session helper without broadening owner enrollment",async()=>{
  const query=vi.fn(async()=>[{active:true}]);
  const db={query} as unknown as MetadataSql;
  const verifier=createPrivateOwnerSessionVerifier(db,owner,true);
  expect(await verifier.isSessionActive(owner,sessionId)).toBe(true);
  expect(query.mock.calls).toHaveLength(1);
  expect(query).toHaveBeenCalledWith(expect.stringContaining("verify_owner_preview_session"),[owner,sessionId]);
  expect(await verifier.isSessionActive("another-owner",sessionId)).toBe(false);
  expect(query.mock.calls).toHaveLength(1);
 });
 it("uses only approved scoped reads with an opaque credential, not a browser session",async()=>{
  const key=createAgentCredential();
  const query=vi.fn(async(_statement:string,params:readonly unknown[])=>[{payload:params[2]==="discover"?{ok:true}:{opportunities:[{id:"1",stage:"PROPOSAL",name:"Example",estimated_value:1000,probability:50}]}}]);
  const registry=await createOwnerPreviewRegistry({query} as unknown as MetadataSql,names)({employeeId:owner,connectionId,revision:1,scopes:["crm.read"]},key.token);
  expect(registry).not.toBeNull();
  expect(discoverGrantedReads(registry!,["crm.read"]).map(t=>t.name)).toEqual(["sales_pipeline"]);
  expect(await registry!["sales_pipeline"]!.invoke({},{toolCallId:"test"})).toMatchObject({open_value:1000,weighted_value:500});
  expect(query).toHaveBeenCalledWith(expect.stringContaining("read_owner_preview_report"),[key.credentialId,key.digest,"sales_pipeline",null]);
 });
 it("rejects a missing or revoked grant before exposing any operations",async()=>{
  const key=createAgentCredential();
  const query=vi.fn(async()=>[{payload:null}]);
  const registry=await createOwnerPreviewRegistry({query} as unknown as MetadataSql,names)({employeeId:owner,connectionId,revision:1,scopes:["crm.read"]},key.token);
  expect(registry).toBeNull();
 });
 it("rejects malformed or incomplete data rather than producing partial totals",async()=>{
  const key=createAgentCredential();
  const query=vi.fn(async(_statement:string,params:readonly unknown[])=>[{payload:params[2]==="discover"?{ok:true}:{opportunities:[{id:"same"},{id:"same"}]}}]);
  const registry=await createOwnerPreviewRegistry({query} as unknown as MetadataSql,names)({employeeId:owner,connectionId,revision:1,scopes:["crm.read"]},key.token);
  await expect(registry!["sales_pipeline"]!.invoke({},{toolCallId:"test"})).rejects.toThrow("Invalid owner report records.");
 });
});

it("publishes all three owner tools through both real HTTP handlers with a valid operator key",async()=>{
 const {createOperatorHandler}=await import("./operator-http.server");
 const {createMcpHandler,MCP_PROTOCOL_VERSION}=await import("./mcp-http.server");
 const {listPilotTools,runPilotTool}=await import("./agent-session.server");
 const key=createAgentCredential(), now=Date.now(), scopes=["crm.read","projects.read","finance.read","work.read"];
 const connection={id:connectionId,employeeId:owner,provider:"muse" as const,label:"Fixture",scopes,status:"active" as const,expiresAt:now+86400000,revision:1};
 const credential={id:key.credentialId,connectionId,digest:key.digest,expiresAt:connection.expiresAt,revokedAt:null};
 const query=vi.fn(async(_statement:string,params:readonly unknown[])=>[{payload:params[2]==="discover"?{ok:true}:{opportunities:[],projects:[],invoices:[],payments:[],tasks:[],leads:[],matches:[]}}]);
 const deps:import("./agent-session.server").AgentSessionDependencies={
  store:{create:async()=>{},findByCredentialId:async(id)=>id===key.credentialId?{connection,credential}:null,findByConnectionId:async()=>connection,revoke:async()=>false,rotate:async()=>false},
  employeeLookup:async()=>({userId:owner,roles:["owner_admin"],active:true}),
  employeeContext:async()=>null,ownerPreviewRegistry:createOwnerPreviewRegistry({query} as unknown as MetadataSql,names),audit:async()=>{},reserveRequest:async()=>true,reviewedTools:names
 };
 const origin="https://example.invalid",authorization="Bearer "+key.token, allowRequest=async()=>true;
 const operator=createOperatorHandler({sessions:deps,allowRequest});
 const response=await operator(new Request(origin+"/api/agent/v1/tools",{headers:{authorization}}));
 expect(response.status).toBe(200);
 const payload=await response.json();
 expect(payload.tools.map((t:{name:string})=>t.name).sort()).toEqual([...names].sort());
 expect(payload.tools.find((t:{name:string})=>t.name==="project_financials").inputSchema.properties.project).toEqual({type:"string",minLength:1,maxLength:200});
 const mcp=createMcpHandler({allowRequest,allowedOrigins:[origin],list:token=>listPilotTools(deps,token),call:(token,name,args)=>runPilotTool(deps,token,name,args)});
 const call=await mcp(new Request(origin+"/api/mcp",{method:"POST",headers:{authorization,"content-type":"application/json",accept:"application/json, text/event-stream","mcp-protocol-version":MCP_PROTOCOL_VERSION},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/list",params:{}})}));
 expect(call.status).toBe(200);
 expect((await call.json()).result.tools).toHaveLength(3);
 const read=await operator(new Request(origin+"/api/agent/v1/execute",{method:"POST",headers:{authorization,"content-type":"application/json"},body:JSON.stringify({name:"business_snapshot",input:{}})}));
 expect(read.status).toBe(200);
 expect(await read.json()).toMatchObject({status:"completed",result:{pipeline:{open_opportunities:0}}});
});

describe("Human-confirmed owner scope expansion",()=>{
 it("keeps existing key, advances connection revision and rebinds grant in one transaction",async()=>{
  const {createOwnerPreviewScopeExpander}=await import("./owner-preview.server");
  const query=vi.fn(async(statement:string)=>statement.startsWith("update")?[{id:connectionId}]:statement.includes("for update")?[{id:connectionId,revision:2}]:[{connection_id:connectionId}]);
  const transaction=vi.fn(async(run:(tx:MetadataSql)=>Promise<unknown>)=>run({query} as unknown as MetadataSql));
  const expand=createOwnerPreviewScopeExpander({query,transaction} as unknown as import("./persistence.server").MetadataDatabase);
  expect(await expand(connectionId,owner,1,["finance.read","crm.read"])).toBe(true);
  expect(transaction).toHaveBeenCalledTimes(1);
  expect(query).toHaveBeenCalledWith(expect.stringContaining("c.scopes <@ $4::text[]"),[connectionId,owner,1,["crm.read","finance.read"]]);
  expect(query).toHaveBeenCalledWith(expect.stringContaining("insert into dpg_agent_private.owner_preview_grants"),[connectionId,owner,2]);
  expect(query.mock.calls.every(([sql])=>!sql.includes("update dpg_agent_private.credentials"))).toBe(true);
 });
 it("fails on stale revision, scope reduction, or invalid duplicate selection without rebinding",async()=>{
  const {createOwnerPreviewScopeExpander}=await import("./owner-preview.server");
  const query=vi.fn(async()=>[]),transaction=vi.fn(async(run:(tx:MetadataSql)=>Promise<unknown>)=>run({query} as unknown as MetadataSql));
  const expand=createOwnerPreviewScopeExpander({query,transaction} as unknown as import("./persistence.server").MetadataDatabase);
  expect(await expand(connectionId,owner,1,["crm.read","crm.read"])).toBe(false);expect(query).not.toHaveBeenCalled();
  expect(await expand(connectionId,owner,1,["crm.read"])).toBe(false);expect(query).toHaveBeenCalledTimes(1);
 });
});
