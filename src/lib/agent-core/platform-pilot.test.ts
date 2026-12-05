import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPlatformSettings } from "./platform-runtime.server";
import { createPrivateOwnerSessionVerifier } from "./platform-session.server";
import type { MetadataSql } from "./persistence.server";
import { externalReadsVerified,durableAuthorizationVerified,nativeOAuthVerified } from "./pilot-gates.server";
import { createAgentDispatcher, dispatchAgentRoute } from "./pilot-router.server";
import { EXECUTIVE_SCOPES, EXECUTIVE_TOOLS } from "./executive-pack";
import { buildBusinessOperations } from "./operations.server";
import { discoverGrantedReads } from "./executor.server";
import type { BusinessOperationContext } from "./context.server";

const ref = "x".repeat(20);
beforeEach(() => {
  const settings = {
    DPG_AGENT_PROJECT_REF: ref,
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
    SUPABASE_URL: `https://${ref}.supabase.co`,
    DPG_AGENT_OWNER_ID: "11111111-1111-4111-8111-111111111111",
    DPG_AGENT_ORIGIN: "https://example.invalid",
    DPG_AGENT_ENCRYPTION_KEY: "ab".repeat(32),
    DPG_AGENT_METADATA_DATABASE_URL: `postgresql://dpg_agent_runtime:fixture@db.${ref}.supabase.co/postgres`,
    DPG_AGENT_REVIEWED_TOOLS: "sales_pipeline",
    DPG_AGENT_EXTERNAL_READS: "",
    DPG_AGENT_POOLER_REGION: "",
    DPG_AGENT_POOLER_HOST: "",
    DPG_AGENT_METADATA_DATABASE_PASSWORD: "",
    DPG_AGENT_DURABLE_AUTHORIZATION:"",
    DPG_AGENT_NATIVE_OAUTH:"",
    DPG_AGENT_PILOT_MODE: "",
    DPG_AGENT_OWNER_CATALOG: "",
    DPG_AGENT_EMPLOYEE_ENROLLMENT: "",
  };
  for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
});
afterEach(() => vi.unstubAllEnvs());
describe("Independent pilot configuration", () => {
  it("pins the runtime to the designated project, login and owner", () => {
    expect(readPlatformSettings().reviewed).toEqual(["sales_pipeline"]);
    expect(externalReadsVerified()).toBe(false);
  });
  it.each([
    ["SUPABASE_URL", "https://other.supabase.co"],
    ["DPG_AGENT_OWNER_ID", "owner"],
    ["DPG_AGENT_ORIGIN", "http://example.invalid"],
    ["DPG_AGENT_ENCRYPTION_KEY", ""],
    ["SUPABASE_PUBLISHABLE_KEY", "sb_secret_fixture"],
    ["DPG_AGENT_REVIEWED_TOOLS", "create_task"],
    ["DPG_AGENT_REVIEWED_TOOLS", "find_media"],
    [
      "DPG_AGENT_METADATA_DATABASE_URL",
      `postgres://postgres:fixture@db.${ref}.supabase.co/postgres`,
    ],
    [
      "DPG_AGENT_METADATA_DATABASE_URL",
      "postgres://dpg_agent_runtime:fixture@db.other.supabase.co/postgres",
    ],
  ])("rejects an invalid %s", (key, value) => {
    vi.stubEnv(key, value);
    expect(readPlatformSettings).toThrow();
  });
  it("accepts only the pinned session pooler with the project's dedicated login",()=>{
    const pooler="aws-0-us-east-1.pooler.supabase.com";
    vi.stubEnv("DPG_AGENT_POOLER_HOST",pooler);
    const url=`postgresql://dpg_agent_runtime.${ref}:fixture@${pooler}:5432/postgres`;
    vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL",url);
    expect(readPlatformSettings().dbUrl).toBe(url);
    for(const bad of [
      url.replace(pooler,"aws-1-us-east-1.pooler.supabase.com"),
      url.replace("dpg_agent_runtime","postgres"),
      url.replace(ref,"y".repeat(20)),
      url.replace(":5432",":6543"),
      url+"?sslmode=disable",
      url.replace("postgresql:","https:"),
    ]){
      vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL",bad);
      expect(readPlatformSettings).toThrow("Invalid pilot database");
    }
    vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL",url);
    vi.stubEnv("DPG_AGENT_POOLER_HOST","example.invalid");
    expect(readPlatformSettings).toThrow("Invalid pilot database");
  });
  it("accepts the independently configured pooler region without duplicated host configuration",()=>{
    vi.stubEnv("DPG_AGENT_POOLER_REGION","us-east-1");
    vi.stubEnv("DPG_AGENT_POOLER_HOST","stale-host.invalid");
    const url=`postgresql://dpg_agent_runtime.${ref}:fixture@aws-1-us-east-1.pooler.supabase.com:5432/postgres`;
    vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL",url);
    expect(readPlatformSettings().dbUrl).toBe(url);
    for(const bad of [
      url.replace("us-east-1","us-west-2"),
      url.replace("pooler.supabase.com","pooler.supabase.com.example.invalid"),
      url.replace(ref,"y".repeat(20)),
      url.replace(":5432",":6543"),
    ]){
      vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL",bad);
      expect(readPlatformSettings).toThrow("Invalid pilot database");
    }
  });
  it("rejects legacy managed cloud endpoints in the independent runtime",()=>{
    vi.stubEnv("SUPABASE_URL","https://c--00000000-0000-4000-8000-000000000000-prod.lovable.cloud");
    vi.stubEnv("SUPABASE_PROJECT_ID",ref);
    expect(readPlatformSettings).toThrow("Pilot project mismatch");
  });
  it("requires an explicit employee gate and rejects write names in expanded mode",()=>{
    vi.stubEnv("DPG_AGENT_PILOT_MODE","employee-pilot");
    vi.stubEnv("DPG_AGENT_REVIEWED_TOOLS","my_work_summary");
    expect(readPlatformSettings).toThrow();
    vi.stubEnv("DPG_AGENT_EMPLOYEE_ENROLLMENT","authorization-verified");
    expect(readPlatformSettings().teamMode).toBe(true);
    vi.stubEnv("DPG_AGENT_REVIEWED_TOOLS","create_task");
    expect(readPlatformSettings).toThrow();
  });
  it("provides scoped discovery while both business transports are locked", async () => {
    const handler = vi.fn(async () => new Response("ok"));
    const dispatch = createAgentDispatcher(
      async () => ({ center: handler, mcp: handler, operator: handler }),
      externalReadsVerified,
    );
    const call = (path: string) => dispatch(new Request("https://example.invalid" + path));
    expect((await call("/api/agent/admin")).status).toBe(200);
    expect((await call("/api/agent/v1/tools")).status).toBe(200);
    for (const path of ["/api/agent/v1/execute", "/api/mcp"]) {
      const r = await call(path);
      expect(r.status).toBe(503);
      expect(await r.json()).toMatchObject({ error: { code: "EXTERNAL_READS_DISABLED" } });
    }
    expect(handler).toHaveBeenCalledTimes(2);
    vi.stubEnv("DPG_AGENT_EXTERNAL_READS", "authorization-verified");
    expect((await call("/api/mcp")).status).toBe(200);
  });
  it("releases request resources on handler failures and gated routes", async () => {
    const close = vi.fn(async () => {});
    const handler = vi.fn(async () => {
      throw new Error("fixture failure");
    });
    const dispatch = createAgentDispatcher(
      async () => ({ close, center: handler, mcp: handler, operator: handler }),
      () => false,
    );
    for (const path of ["/api/mcp", "/api/agent/admin"]) {
      expect((await dispatch(new Request("https://example.invalid" + path))).status).toBe(503);
    }
    expect(handler).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(2);
  });
  it.each(["", "staging", "production"])(
    "leaves the public dispatcher disabled in mode %s",
    async (mode) => {
      vi.stubEnv("DPG_AGENT_PILOT_MODE", mode);
      expect(
        await (
          await dispatchAgentRoute(new Request("https://example.invalid/api/agent/admin"))
        ).json(),
      ).toMatchObject({ error: { code: "PILOT_DISABLED" } });
    },
  );
  it("discovers every executive pack tool through the read registry", () => {
    const registry = buildBusinessOperations({} as BusinessOperationContext);
    const names = discoverGrantedReads(registry, EXECUTIVE_SCOPES).map((t) => t.name);
    for (const tool of EXECUTIVE_TOOLS) expect(names).toContain(tool.name);
    expect(EXECUTIVE_SCOPES.every((scope) => scope.endsWith(".read"))).toBe(true);
  });
});

it("durable routes remain independently gated and do not fall back to the legacy operator",async()=>{
 const pilot=vi.fn(async()=>new Response("pilot"));
 const durable=vi.fn(async()=>new Response("durable"));
 const route="/api/agent/v2/tools";
 const request=new Request("https://example.invalid"+route);
 const disabled=createAgentDispatcher(async()=>({center:pilot,operator:pilot,mcp:pilot}),externalReadsVerified);
 expect((await disabled(request)).status).toBe(503);
 vi.stubEnv("DPG_AGENT_EXTERNAL_READS","authorization-verified");
 expect(durableAuthorizationVerified()).toBe(false);
 expect((await disabled(request)).status).toBe(503);
 expect(pilot).not.toHaveBeenCalled();
 vi.stubEnv("DPG_AGENT_DURABLE_AUTHORIZATION","authorization-verified");
 expect(durableAuthorizationVerified()).toBe(true);
 const enabled=createAgentDispatcher(async()=>({center:pilot,operator:pilot,mcp:pilot,durable}),externalReadsVerified);
 expect(await (await enabled(request)).text()).toBe("durable");
 expect(durable).toHaveBeenCalledTimes(1);
});

it("keeps OAuth metadata and resource routes behind their independent runtime gate",async()=>{
 const legacy=vi.fn(async()=>new Response("legacy"));
 const oauth=vi.fn(async()=>new Response("oauth"));
 const paths=["/.well-known/oauth-authorization-server","/.well-known/oauth-protected-resource/api/mcp/oauth","/api/mcp/oauth","/api/agent/oauth/authorize","/api/agent/oauth/consent","/api/agent/oauth/token"];
 const request=(path:string)=>new Request("https://example.invalid"+path);
 const disabled=createAgentDispatcher(async()=>({center:legacy,operator:legacy,mcp:legacy}),externalReadsVerified);
 vi.stubEnv("DPG_AGENT_EXTERNAL_READS","authorization-verified");
 vi.stubEnv("DPG_AGENT_DURABLE_AUTHORIZATION","authorization-verified");
 expect(nativeOAuthVerified()).toBe(false);
 for(const path of paths)expect(await (await disabled(request(path))).json()).toMatchObject({error:{code:"OAUTH_DISABLED"}});
 expect(legacy).not.toHaveBeenCalled();
 vi.stubEnv("DPG_AGENT_NATIVE_OAUTH","authorization-verified");
 expect(nativeOAuthVerified()).toBe(true);
 const enabled=createAgentDispatcher(async()=>({center:legacy,operator:legacy,mcp:legacy,oauth}),externalReadsVerified);
 for(const path of paths)expect(await (await enabled(request(path))).text()).toBe("oauth");
 expect(oauth).toHaveBeenCalledTimes(paths.length);
 expect(legacy).not.toHaveBeenCalled();
});

describe("Hosted native owner session verification",()=>{
  it("uses the private boolean helper and rejects other owners without querying",async()=>{
    const owner="11111111-1111-4111-8111-111111111111";
    const other="22222222-2222-4222-8222-222222222222";
    const session="33333333-3333-4333-8333-333333333333";
    const query=vi.fn(async()=>[{active:true}]);
    const verifier=createPrivateOwnerSessionVerifier({query} as unknown as MetadataSql,owner);
    expect(await verifier.employeeLookup(other)).toBeNull();
    expect(await verifier.isSessionActive(other,session)).toBe(false);
    expect(query).not.toHaveBeenCalled();
    expect(await verifier.employeeLookup(owner)).toEqual({userId:owner,roles:["owner_admin"],active:true});
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining("verify_cloud_owner_identity"),[owner,null,"false"]);
    expect(await verifier.isSessionActive(owner,session)).toBe(true);
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining("verify_cloud_owner_identity"),[owner,session,"true"]);
    query.mockResolvedValueOnce([{active:false}]);
    expect(await verifier.isSessionActive(owner,session)).toBe(false);
  });
});

it("returns bounded diagnostics rather than raw configuration or driver errors",async()=>{
  const {PilotStartupError,classifyPilotFailure}=await import("./transport-utils");
  vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL","not-a-url");
  expect(()=>readPlatformSettings()).toThrow("Invalid pilot database URL syntax");
  expect(classifyPilotFailure({code:"28P01",message:"secret fixture"})).toBe("PILOT_DB_AUTH");
  expect(classifyPilotFailure({code:"ENOTFOUND",message:"secret fixture"})).toBe("PILOT_DB_NETWORK");
  expect(classifyPilotFailure({code:"42501",message:"secret fixture"})).toBe("PILOT_DB_SCHEMA");
  const dispatch=createAgentDispatcher(async()=>{throw new PilotStartupError("PILOT_CONFIG_DB_HOST","Invalid pilot database pooler hostname.");},()=>false);
  const r=await dispatch(new Request("https://example.invalid/api/agent/admin"));
  expect(r.status).toBe(503);
  expect(await r.json()).toEqual({error:{code:"PILOT_CONFIG_DB_HOST"}});
});

it("builds the restricted pooler URL from separate password and host settings",()=>{
  vi.stubEnv("DPG_AGENT_POOLER_REGION","us-east-1");
  vi.stubEnv("DPG_AGENT_POOLER_HOST","aws-0-us-east-1.pooler.supabase.com");
  vi.stubEnv("DPG_AGENT_METADATA_DATABASE_PASSWORD","fixture@password:with/symbols");
  vi.stubEnv("DPG_AGENT_METADATA_DATABASE_URL","not-a-url");
  expect(readPlatformSettings().dbUrl).toBe(`postgresql://dpg_agent_runtime.${ref}:fixture%40password%3Awith%2Fsymbols@aws-0-us-east-1.pooler.supabase.com:5432/postgres`);
});
