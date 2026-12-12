import {describe,it,expect,vi} from "vitest";
import {createAgentDiscoveryHandler} from "./agent-bootstrap.server";
import {createAgentCredential} from "./credentials.server";
import {defineOperation} from "./registry";
import {listPilotTools,type AgentSessionDependencies} from "./agent-session.server";
import {z} from "zod";
const origin="https://example.invalid";
function fixture(scopes:string[]){
 const key=createAgentCredential(),owner="11111111-1111-4111-8111-111111111111",id="22222222-2222-4222-8222-222222222222",expiresAt=Date.now()+86400000;
 const connection={id,employeeId:owner,provider:"muse" as const,label:"Test agent",scopes,status:"active" as const,expiresAt,revision:1};
 const credential={id:key.credentialId,connectionId:id,digest:key.digest,expiresAt,revokedAt:null as number|null};
 const read=vi.fn(async()=>({pipeline:{open_value:472000}}));
 const deps:AgentSessionDependencies={
 store:{create:async()=>{},findByCredentialId:async k=>k===key.credentialId?{connection,credential}:null,findByConnectionId:async()=>connection,revoke:async()=>false,rotate:async()=>false},
 employeeLookup:async()=>({userId:owner,roles:["owner_admin"],active:true}),employeeContext:async()=>null,
 ownerPreviewRegistry:async()=>({sales_pipeline:defineOperation({description:"Pipeline",inputSchema:z.object({}).strict(),execute:read}),business_snapshot:defineOperation({description:"Snapshot",inputSchema:z.object({}).strict(),execute:read})}),
 reviewedTools:["sales_pipeline","business_snapshot"],audit:async()=>{},reserveRequest:async()=>true
 };
 const handle=createAgentDiscoveryHandler({origin,sessions:deps,allowRequest:async()=>true});
 return {key,credential,deps,read,call:(path:string,token:string|null=key.token)=>handle(new Request(origin+"/api/agent/v1/"+path,{headers:token?{authorization:"Bearer "+token}:{}}))};
}
describe("Live owner bootstrap",()=>{
 it("returns the live scoped registry, seed snapshot, exact protocol and honest route status in one response",async()=>{
  const f=fixture(["crm.read","projects.read","finance.read","work.read"]);
  const r=await f.call("bootstrap");
  expect(r.status).toBe(200);
  const b=await r.json();
  expect(b.platform).toMatchObject({data_source:"seed",environment:"staging",test_host:origin,canonical_host:null});
  expect(b.connection).toMatchObject({mcp_protocol_version:"2025-11-25",session_support:false});
  expect(b.snapshot.pipeline.open_value).toBe(472000);
  expect(b.tools).toEqual(await listPilotTools(f.deps,f.key.token));
  expect(b.planned_routes.every((r:{planned:boolean})=>r.planned)).toBe(true);
  expect(JSON.stringify(b)).not.toContain(f.key.token);
  const pack=await (await f.call("agent-pack")).json();
  expect(pack.pack_version).toBe(b.pack_version);
  expect(pack.tools).toEqual(b.tools);
  expect(pack.onboarding).toEqual(b.onboarding);
  expect(pack.onboarding.reads.sort()).toEqual(["business_snapshot","sales_pipeline"]);
  expect(pack.onboarding.drafts).toEqual([]);
  expect(await (await f.call("health")).json()).toMatchObject({ready:true,data_source:"seed"});
 });
 it("does not expose an executive snapshot to a narrow CRM key",async()=>{
  const f=fixture(["crm.read"]);
  const b=await (await f.call("bootstrap")).json();
  expect(b.snapshot_status).toBe("not_authorized");
  expect(b.snapshot).toBeNull();
  expect(b.tools.map((t:{name:string})=>t.name)).toEqual(["sales_pipeline"]);
  expect(f.read).not.toHaveBeenCalled();
 });
 it("rejects missing, malformed and revoked credentials",async()=>{
  const f=fixture(["crm.read"]);
  expect(await (await f.call("bootstrap",null)).json()).toMatchObject({error:{code:"AUTH_MISSING"}});
  expect(await (await f.call("bootstrap","wrong")).json()).toMatchObject({error:{code:"AUTH_MALFORMED"}});
  f.credential.revokedAt=Date.now();
  expect((await f.call("bootstrap")).status).toBe(401);
 });
});
