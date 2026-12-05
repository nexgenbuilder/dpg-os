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
