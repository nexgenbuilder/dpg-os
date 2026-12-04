import {createPendingAuthorizationStore} from "./oauth-pending.server";
import {createOAuthCodeStore} from "./oauth-code-store.server";
import {createDurableWorkBridge,createDurableEmployeeLookup} from "./durable-work-bridge.server";
import {createRenewableCredentialStore} from "./renewable-credentials.server";
import {createDurableConsentStore} from "./durable-consent-store.server";
import {createCompanyAgentAdmin} from "./company-agent-admin.server";
import {readAssistantContext} from "../assistant/context.server";
import { EXECUTIVE_SCOPES, EXECUTIVE_TOOLS } from "./executive-pack";
import { createPilotRuntime } from "./pilot-runtime.server";
import { createAgentDispatcher } from "./pilot-router.server";
import { createPlatformSessionVerifier } from "./platform-session.server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { sealDelegation, unsealDelegation } from "./delegation-crypto.server";
import { createPersistentConnectionStore, createPersistentAuditSink, createPersistentRequestBudget, createPersistentDelegationStore, purgeExpiredDelegations, type MetadataSql, type MetadataDatabase } from "./persistence.server";
import { provisionPilotConnection, authenticatePilotConnection, rotatePilotCredential, revokePilotConnection } from "./connections.server";

const schema = readFileSync(new URL("../../../drizzle/migrations/0023_agent_private.sql", import.meta.url), "utf8");
const owner = { userId: randomUUID(), roles: ["owner_admin"], active: true };
const lookup = async () => owner;
let pg: PGlite;
let db: MetadataDatabase;
beforeEach(async () => {
  pg = new PGlite();
  await pg.exec("create role anon; create role authenticated;");
  await pg.exec(schema);
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0033_agent_connection_contacts.sql",import.meta.url),"utf8"));
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0034_agent_company_admin.sql",import.meta.url),"utf8"));
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0035_agent_durable_consent.sql",import.meta.url),"utf8"));
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0036_agent_renewable_credentials.sql",import.meta.url),"utf8"));
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0038_agent_oauth_codes.sql",import.meta.url),"utf8"));
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0039_agent_oauth_pending.sql",import.meta.url),"utf8"));
  // Exercise the actual non-owner runtime role with RLS enabled.
  await pg.exec("set role dpg_agent_metadata;");
  const adapt = (client: Pick<PGlite, "query">): MetadataSql => ({
    async query<T extends object>(statement: string, parameters: readonly (string | number | null | readonly string[])[]) {
      const result = await client.query<T>(statement, [...parameters]);
      return result.rows;
    },
  });
  db = { ...adapt(pg), transaction: run => pg.transaction(tx => run(adapt(tx))) };
}, 30_000);
afterEach(async () => { await pg?.close(); });
async function provision() {
  const store = createPersistentConnectionStore(db);
  const now = Date.now();
  const issued = await provisionPilotConnection(store, owner, { provider: "muse", label: "Pilot", scopes: ["crm.read"], expiresAt: now+3600000 }, now);
  return { store, issued, now };
}
describe("private agent persistence (PostgreSQL semantics)", () => {
  it("persists and authenticates, then atomically rotates and revokes", async () => {
    const { store, issued, now } = await provision();
    expect(await authenticatePilotConnection(store, lookup, issued.token, now)).not.toBeNull();
    const rotated = await rotatePilotCredential(store, owner, issued.connection.id, now+1800000, now);
    expect(await authenticatePilotConnection(store, lookup, issued.token, now)).toBeNull();
    expect(await authenticatePilotConnection(store, lookup, rotated.token, now)).not.toBeNull();
    expect(await revokePilotConnection(store, owner, issued.connection.id, now)).toBe(true);
    expect(await authenticatePilotConnection(store, lookup, rotated.token, now)).toBeNull();
  });
  it("rejects stale revisions and wrong owner, rolls back failed credential rotation", async () => {
    const { store, issued, now } = await provision();
    const id = issued.connection.id;
    const record = await db.query<{id: string; digest: string}>("select id,digest from dpg_agent_private.credentials where connection_id=$1",[id]);
    const original = record[0]!;
    expect(await store.revoke(id,randomUUID(),1,now)).toBe(false);
    expect(await store.revoke(id,owner.userId,99,now)).toBe(false);
    await expect(store.rotate(id,owner.userId,1,{id:original.id,connectionId:id,digest:original.digest,expiresAt:now+1800000,revokedAt:null},now)).rejects.toThrow();
    expect((await store.findByConnectionId(id))?.revision).toBe(1);
    expect(await authenticatePilotConnection(store,lookup,issued.token,now)).not.toBeNull();
  });
  it("requires an audit start, accepts one terminal event, and disallows audit updates", async () => {
    const { issued } = await provision();
    const audit = createPersistentAuditSink(db);
    const event = { executionId: randomUUID(), employeeId: owner.userId, connectionId: issued.connection.id, operation: "sales_pipeline" };
    await expect(audit({...event,phase:"completed"})).rejects.toThrow();
    await audit({...event,phase:"started"});
    await audit({...event,phase:"completed"});
    await expect(audit({...event,phase:"failed"})).rejects.toThrow();
    await expect(db.query("update dpg_agent_private.execution_events set operation='other' returning id",[])).rejects.toThrow();
  });
  it("enforces a 60-request budget in one database minute and denies wrong owners", async () => {
    const { issued } = await provision();
    await db.transaction(async tx => {
      const reserve = createPersistentRequestBudget(tx);
      expect(await reserve(issued.connection.id,randomUUID())).toBe(false);
      for(let i=0;i<60;i++) expect(await reserve(issued.connection.id,owner.userId)).toBe(true);
      expect(await reserve(issued.connection.id,owner.userId)).toBe(false);
    });
  });
  it("blocks ordinary authenticated clients from reading the private schema", async () => {
    await provision();
    await pg.exec("reset role; set role authenticated;");
    await expect(pg.query("select * from dpg_agent_private.credentials")).rejects.toThrow();
  });
});

describe("persistent delegated grants", () => {
  it("binds encrypted consent to the employee and connection revision", async () => {
    const { store, issued, now } = await provision();
    const delegation = createPersistentDelegationStore(db);
    const key = randomBytes(32).toString("hex");
    const sealed = sealDelegation("synthetic-token", { connectionId: issued.connection.id,
      employeeId: owner.userId,sessionId:randomUUID(),expiresAt:now+60000 }, key, now);
    expect(await delegation.save(sealed,99)).toBe(false);
    expect(await delegation.save({...sealed,employeeId:randomUUID()},1)).toBe(false);
    expect(await delegation.save(sealed,1)).toBe(true);
    expect(await delegation.find(issued.connection.id,randomUUID())).toBeNull();
    const stored = await delegation.find(issued.connection.id,owner.userId);
    expect(stored).not.toBeNull();
    expect(unsealDelegation(stored!,key,now)).toBe("synthetic-token");
    await rotatePilotCredential(store,owner,issued.connection.id,now+1800000,now);
    expect(await delegation.find(issued.connection.id,owner.userId)).toBeNull();
    expect(await delegation.save(sealed,1)).toBe(false);
    expect(await delegation.save(sealed,2)).toBe(true);
    await revokePilotConnection(store,owner,issued.connection.id,now);
    expect(await delegation.find(issued.connection.id,owner.userId)).toBeNull();
  });
  it("ignores and purges expired encrypted grants", async () => {
    const { issued, now } = await provision();
    const delegation = createPersistentDelegationStore(db);
    const sealed = sealDelegation("synthetic-token",{connectionId:issued.connection.id,employeeId:owner.userId,
      sessionId:randomUUID(),expiresAt:now+60000},randomBytes(32).toString("hex"),now);
    expect(await delegation.save(sealed,1)).toBe(true);
    await db.query("update dpg_agent_private.delegations set expires_at=now()-interval '1 second' returning connection_id",[]);
    expect(await delegation.find(issued.connection.id,owner.userId)).toBeNull();
    expect(await purgeExpiredDelegations(db)).toBe(1);
  });
});

it("exercises the synthetic owner, Operator and MCP lifecycle through the dispatcher", async () => {
  const origin = "https://fixture.invalid";
  const sessionId = randomUUID();
  const payload = {
    sub: owner.userId,
    session_id: sessionId,
    aal: "aal2",
    exp: Math.floor(Date.now() / 1000) + 600,
  };
  const fixtureToken = (aal:string) =>
    "header." + Buffer.from(JSON.stringify({...payload,aal})).toString("base64url") + ".signature";
  const human = fixtureToken("aal2");
  const firstFactor = fixtureToken("aal1");
  await pg.exec(`reset role;
    create schema auth;
    create table auth.users(id uuid, deleted_at timestamptz, is_anonymous boolean, banned_until timestamptz);
    create table auth.sessions(id uuid, user_id uuid, not_after timestamptz, created_at timestamptz);
    alter table auth.users enable row level security;
    alter table auth.sessions enable row level security;
    create table public.profiles(id uuid primary key,is_active boolean not null);
    alter table public.profiles enable row level security;
    create table public.user_roles(user_id uuid, role text);
    alter table public.user_roles enable row level security;`);
  await pg.query("insert into auth.users(id) values ($1)", [owner.userId]);
  await pg.query("insert into auth.sessions values ($1,$2,null,now())", [sessionId, owner.userId]);
  await pg.query("insert into public.user_roles values ($1,'owner_admin')", [owner.userId]);
  await pg.exec(
    readFileSync(
      new URL("../../../drizzle/migrations/0024_agent_session_grants.sql", import.meta.url),
      "utf8",
    ),
  );
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0025_agent_owner_visibility.sql",import.meta.url),"utf8"));
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/0031_agent_employee_enrollment.sql",import.meta.url),"utf8"));
  const other=randomUUID();
  await pg.query("insert into auth.users(id) values ($1)",[other]);
  await pg.query("insert into auth.sessions values ($1,$2,null,now())",[randomUUID(),other]);
  await pg.query("insert into public.profiles values ($1,true),($2,true)",[owner.userId,other]);
  await pg.query("insert into public.user_roles values ($1,'owner_admin')",[other]);
  await pg.exec("set role dpg_agent_metadata");
  expect((await pg.query("select id from auth.users")).rows).toEqual([]);
  await pg.exec("reset role");
  await pg.query("insert into dpg_agent_private.pilot_owner(employee_id) values ($1)",[owner.userId]);
  await pg.exec("set role dpg_agent_metadata");
  expect((await pg.query("select id from auth.users")).rows).toEqual([{id:owner.userId}]);
  expect((await pg.query("select id from auth.sessions")).rows).toEqual([{id:sessionId}]);
  vi.stubEnv("SUPABASE_URL", origin);
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_fixture");
  let failBusinessRead = false;
  let activeProfile = true;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (
      new URL(request.url).origin !== origin ||
      !["Bearer " + human, "Bearer " + firstFactor].includes(request.headers.get("authorization") ?? "") ||
      request.method !== "GET"
    )
      throw new Error("Unexpected fixture request");
    switch (new URL(request.url).pathname) {
      case "/auth/v1/user":
        return Response.json({ id: owner.userId, email: "owner@example.invalid" });
      case "/rest/v1/profiles":
        return Response.json({ full_name: "Fixture owner", is_active:activeProfile });
      case "/rest/v1/user_roles":
        return Response.json([{ role: "owner_admin" }]);
      case "/rest/v1/projects":
        return Response.json([{id:"fixture-project",name:"Synthetic patio",status:"ACTIVE",contract_value:200,estimated_cost:100}],{headers:{"content-range":"0-0/1"}});
      case "/rest/v1/invoices":
        return Response.json([
          {id:"fixture-issued",invoice_number:"B",status:"PARTIAL",total:90,due_date:"2020-02-01"},
          {id:"fixture-draft",status:"DRAFT",total:800},
          {id:"fixture-void",status:"VOID",total:500},
          {id:"fixture-viewed",invoice_number:"A",status:"VIEWED",total:25,due_date:"2020-01-01"}
        ],{headers:{"content-range":"0-3/4"}});
      case "/rest/v1/payments":
        if(new URL(request.url).searchParams.has("invoice_id"))return Response.json([{id:"deposit",invoice_id:null,amount:15}],{headers:{"content-range":"0-0/1"}});
        const receipts=[{id:"fixture-payment",invoice_id:"fixture-issued",amount:30}];
        if(!new URL(request.url).searchParams.has("invoices.project_id"))return Response.json([...receipts,{id:"deposit",invoice_id:null,amount:15}],{headers:{"content-range":"0-1/2"}});
        return Response.json(receipts,{headers:{"content-range":"0-0/1"}});
      case "/rest/v1/tasks": {
        const rows=Array.from({length:7},(_,i)=>({id:String(i),title:"Task "+i,status:"OPEN",due_at:"2020-01-01",priority:i===6?"URGENT":"LOW"}));
        return Response.json(rows,{headers:{"content-range":"0-6/7"}});
      }
      case "/rest/v1/leads":
      case "/rest/v1/project_original_budgets":
      case "/rest/v1/expense_project_cost_rows":
      case "/rest/v1/expenses":
      case "/rest/v1/change_orders":
        return Response.json([],{headers:{"content-range":"*/0"}});
      case "/rest/v1/opportunities": {
        if (failBusinessRead)
          return Response.json({ message: "Fixture read failed" }, { status: 403 });
        const query = new URL(request.url).searchParams;
        const offset = Number(query.get("offset"));
        const length = Math.min(501 - offset, Number(query.get("limit")));
        const rows = Array.from({ length }, (_, i) => ({
          id: String(offset + i),
          stage: "OPEN",
          estimated_value: 25,
        }));
        return Response.json(rows, {
          headers: { "content-range": offset + "-" + (offset + length - 1) + "/501" },
        });
      }
      default:
        throw new Error("Unexpected fixture endpoint");
    }
  });
  try {
    const runtime = createPilotRuntime({
      db,
      encryptionKey: randomBytes(32).toString("hex"),
      allowedOrigins: [origin],
      reviewedTools: EXECUTIVE_TOOLS.map(t=>t.name),
      allowRequest: async (r) => new URL(r.url).origin === origin,
      ...createPlatformSessionVerifier(db, owner.userId),
    });
    const dispatch = createAgentDispatcher(async () => runtime,()=>true);
    const request = (path: string, token: string, body?: object) =>
      dispatch(
        new Request(origin + path, {
          method: body ? "POST" : "GET",
          headers: {
            origin,
            authorization: "Bearer " + token,
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": "2025-11-25",
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    const admin = (body?: object) => request("/api/agent/admin", human, body);
    expect(await createPlatformSessionVerifier(db,randomUUID()).employeeLookup(owner.userId)).toBeNull();
    expect((await request("/api/agent/admin",firstFactor)).status).toBe(200);
    expect((await request("/api/agent/admin",firstFactor,{action:"create"})).status).toBe(403);
    const create = await admin({
      action: "create",
      provider: "other",
      label: "Synthetic client",
      days: 1,
      scopes: ["crm.read"],
      consent: true,
    });
    expect(create.status).toBe(201);
    expect(create.headers.get("cache-control")).toContain("no-store");
    const { token, connectionId } = await create.json();
    const manage = (action: string) => admin({ action, connectionId, consent: true });
    const list = (credential: string) => request("/api/agent/v1/tools", credential);
    expect((await list(token)).status).toBe(401);
    expect((await (await admin()).json()).connections[0]).toMatchObject({firstSeenAt:null,lastSeenAt:null});
    expect((await manage("authorize")).status).toBe(200);
    expect(await (await list(token)).json()).toMatchObject({ tools: [{ name: "sales_pipeline" }] });
    const execute = (name: string) => request("/api/agent/v1/execute", token, { name, input: {} });
    expect(await (await execute("sales_pipeline")).json()).toMatchObject({
      status: "completed",
      result: { open_value: 12525, open_opportunities: 501 },
    });
    expect((await execute("create_customer")).status).toBe(403);
    const rpc = await request("/api/mcp", token, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "sales_pipeline", arguments: {} },
    });
    expect(await rpc.json()).toMatchObject({ id: 1, result: { isError: false } });
    failBusinessRead = true;
    expect(await (await execute("sales_pipeline")).json()).toMatchObject({
      status: "failed",
      error: { code: "READ_FAILED" },
    });
    const snapshot = await (await admin()).json();
    expect(snapshot.activity).toHaveLength(6);
    expect(snapshot.connections[0].firstSeenAt).toEqual(expect.any(Number));
    expect(snapshot.connections[0].lastSeenAt).toBeGreaterThanOrEqual(snapshot.connections[0].firstSeenAt);
    expect(JSON.stringify(snapshot)).not.toContain(human);
    expect(JSON.stringify(snapshot)).not.toContain(token);
    failBusinessRead=false;
    const packConnection=await admin({action:"create",provider:"other",label:"Synthetic executive briefing",
      scopes:EXECUTIVE_SCOPES,days:1,consent:true});
    expect(packConnection.status).toBe(201);
    const pack=await packConnection.json();
    expect((await admin({action:"authorize",connectionId:pack.connectionId,consent:true})).status).toBe(200);
    const briefing=await request("/api/agent/v1/execute",pack.token,{name:"business_snapshot",input:{}});
    const summary=await briefing.json();
    expect(summary.result.attention.slice(0,3)).toMatchObject([{title:"Invoice A is unpaid"},{title:"Invoice B is unpaid",detail:"$60 due 2020-02-01"},{title:"Task 6"}]);
    expect(summary).toMatchObject({status:"completed",result:{
      projects:{active:1},pipeline:{open_value:12525},money:{invoiced:115,collected:45,unallocated_payments:15,outstanding:85}
    }});
    const project=await request("/api/agent/v1/execute",pack.token,{name:"project_financials",input:{project:"Synthetic patio"}});
    expect(await project.json()).toMatchObject({status:"completed",result:{
      found:true,current_contract:200,invoiced:115,collected:45,unallocated_payments:15,outstanding:85
    }});
    await pg.exec("reset role");
    await pg.query("update public.profiles set is_active=false where id=$1",[owner.userId]);
    await pg.exec("set role dpg_agent_metadata");
    expect((await manage("authorize")).status).toBe(403);
    expect((await list(token)).status).toBe(401);
    expect((await execute("sales_pipeline")).status).toBe(401);
    await pg.exec("reset role");
    await pg.query("update public.profiles set is_active=true where id=$1",[owner.userId]);
    await pg.exec("set role dpg_agent_metadata");
    activeProfile=false;
    await expect(readAssistantContext(new Request(origin,{headers:{authorization:"Bearer "+human}}))).rejects.toMatchObject({status:403});
    expect((await execute("sales_pipeline")).status).toBe(401);
    activeProfile=true;
    const rotated = await manage("rotate");
    expect(rotated.status).toBe(200);
    const next = (await rotated.json()).token;
    expect((await list(token)).status).toBe(401);
    expect((await list(next)).status).toBe(401);
    expect((await (await admin()).json()).connections.find((c:{id:string})=>c.id===connectionId)).toMatchObject({firstSeenAt:null,lastSeenAt:null});
    expect((await manage("authorize")).status).toBe(200);
    expect((await list(next)).status).toBe(200);
    expect((await manage("revoke")).status).toBe(200);
    expect((await list(next)).status).toBe(401);
    // Company administration cannot impersonate another employee and requires
    // the pinned live owner. The HTTP layer additionally verifies AAL2.
    const company=createCompanyAgentAdmin(db,owner.userId);
    const actor={employeeId:owner.userId,sessionId};
    const target=await provisionPilotConnection(runtime.connections,{userId:other,roles:["sales_rep"],active:true},{provider:"other",label:"Team assistant",scopes:["crm.read"],expiresAt:Date.now()+600000},Date.now(),true);
    const targetId=target.connection.id;
    const overview=await company.overview(actor);
    expect(overview?.connections.some(c=>c.id===targetId&&c.employeeId===other)).toBe(true);
    expect(await company.overview({employeeId:other,sessionId})).toBeNull();
    expect(await company.disconnect({employeeId:other,sessionId},targetId,1,"Not allowed")).toBe(false);
    expect(await company.disconnect(actor,targetId,2,"Stale revision")).toBe(false);
    await pg.exec("reset role; revoke insert on dpg_agent_private.connection_admin_events from dpg_agent_metadata; set role dpg_agent_metadata;");
    await expect(company.disconnect(actor,targetId,1,"Audit failure")).rejects.toThrow();
    expect((await runtime.connections.findByConnectionId(targetId))?.status).toBe("active");
    await pg.exec("reset role; grant insert on dpg_agent_private.connection_admin_events to dpg_agent_metadata; set role dpg_agent_metadata;");
    expect(await company.disconnect(actor,targetId,1,"Employee offboarding")).toBe(true);
    expect(await company.disconnect(actor,targetId,1,"Duplicate")).toBe(false);
    expect(await authenticatePilotConnection(runtime.connections,async()=>({userId:other,roles:["sales_rep"],active:true}),target.token,Date.now(),true)).toBeNull();
    expect((await company.overview(actor))?.disconnectHistory).toMatchObject([{actorId:owner.userId,employeeId:other,connectionId:targetId,reason:"Employee offboarding"}]);
    await expect(db.query("update dpg_agent_private.connection_admin_events set reason='Changed' returning id",[])).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

describe("durable consent persistence",()=>{
 it("records one exact reviewed grant, retains original timestamp on retry, and rejects scope or owner mismatch",async()=>{
  const {issued}=await provision();
  const store=createDurableConsentStore(db);
  const id=issued.connection.id;
  const input={connectionId:id,employeeId:owner.userId,securityRevision:1,approvedScopes:["crm.read"],allowedScopes:["crm.read"]};
  expect(await store.grant({...input,employeeId:randomUUID()})).toBe(false);
  expect(await store.grant({...input,approvedScopes:["finance.read"],allowedScopes:["finance.read"]})).toBe(false);
  expect(await store.grant({...input,allowedScopes:[]})).toBe(false);
  expect(await store.grant({...input,securityRevision:2})).toBe(false);
  expect(await store.grant(input)).toBe(true);
  const saved=await store.findCurrent(id,owner.userId);
  expect(saved).toMatchObject({connectionId:id,employeeId:owner.userId,securityRevision:1,scopes:["crm.read"],revokedAt:null});
  expect(Number.isSafeInteger(saved?.grantedAt)).toBe(true);
  expect(await store.grant(input)).toBe(true);
  expect(await store.findCurrent(id,owner.userId)).toEqual(saved);
  expect(await store.findCurrent(id,randomUUID())).toBeNull();
 });
 it("invalidates consent atomically on rotation and disconnect without deleting grant history",async()=>{
  const {issued,store:connections,now}=await provision();
  const id=issued.connection.id,store=createDurableConsentStore(db);
  const input={connectionId:id,employeeId:owner.userId,securityRevision:1,approvedScopes:["crm.read"],allowedScopes:["crm.read"]};
  expect(await store.grant(input)).toBe(true);
  await rotatePilotCredential(connections,owner,id,now+1800000,now);
  expect(await store.findCurrent(id,owner.userId)).toBeNull();
  expect(await store.grant(input)).toBe(false);
  expect(await store.grant({...input,securityRevision:2})).toBe(true);
  await revokePilotConnection(connections,owner,id,now);
  expect(await store.findCurrent(id,owner.userId)).toBeNull();
  const history=await db.query<{security_revision:number;revoked:boolean}>("select security_revision,revoked_at is not null as revoked from dpg_agent_private.durable_consents where connection_id=$1 order by security_revision",[id]);
  expect(history).toEqual([{security_revision:1,revoked:true},{security_revision:2,revoked:true}]);
  await expect(db.query("update dpg_agent_private.durable_consents set revoked_at=null where connection_id=$1 returning connection_id",[id])).resolves.toEqual([]);
  await expect(db.query("delete from dpg_agent_private.durable_consents where connection_id=$1 returning connection_id",[id])).rejects.toThrow();
  await pg.exec("reset role; set role authenticated;");
  await expect(pg.query("select * from dpg_agent_private.durable_consents")).rejects.toThrow();
 });
});

describe("renewable credential persistence",()=>{
 async function fixture(){
  const {issued,store,now}=await provision();
  const connectionId=issued.connection.id;
  const consent=createDurableConsentStore(db);
  const allowedScopes=["crm.read"];
  let active=true;
  const keys=createRenewableCredentialStore(db,async(_tx,userId)=>({userId,active,enrolled:true,allowedScopes}));
  expect(await keys.provision(owner.userId,connectionId,1)).toBeNull();
  expect(await consent.grant({employeeId:owner.userId,connectionId,securityRevision:1,approvedScopes:allowedScopes,allowedScopes})).toBe(true);
  return {keys,consent,connectionId,store,now,offboard:()=>{active=false;}};
 }
 it("renews credentials without changing consent, invalidates old access, and rejects refresh replay",async()=>{
  const f=await fixture();
  expect(await f.keys.provision(randomUUID(),f.connectionId,1)).toBeNull();
  const first=(await f.keys.provision(owner.userId,f.connectionId,1))!;
  expect(first.generation).toBe(1);
  expect(await f.keys.provision(owner.userId,f.connectionId,1)).toBeNull();
  expect(await f.keys.authenticate(first.refreshToken)).toBeNull();
  expect(await f.keys.refresh(first.accessToken)).toBeNull();
  expect(await f.keys.authenticate(first.accessToken)).toMatchObject({employeeId:owner.userId,scopes:["crm.read"]});
  const grant=await f.consent.findCurrent(f.connectionId,owner.userId);
  const second=(await f.keys.refresh(first.refreshToken))!;
  expect(second.generation).toBe(2);
  expect(await f.consent.findCurrent(f.connectionId,owner.userId)).toEqual(grant);
  expect((await f.store.findByConnectionId(f.connectionId))?.revision).toBe(1);
  expect(await f.keys.authenticate(first.accessToken)).toBeNull();
  expect(await f.keys.authenticate(second.accessToken)).not.toBeNull();
  const invalid=first.refreshToken.slice(0,-43)+"A".repeat(43);
  expect(await f.keys.refresh(invalid)).toBeNull();
  expect(await f.keys.authenticate(second.accessToken)).not.toBeNull();
  expect(await f.keys.refresh(first.refreshToken)).toBeNull();
  expect(await f.keys.authenticate(second.accessToken)).toBeNull();
  expect(await f.keys.refresh(second.refreshToken)).toBeNull();
  expect(await f.keys.provision(owner.userId,f.connectionId,1)).toBeNull();
  const rows=await db.query("select * from dpg_agent_private.renewable_credentials",[]);
  for(const secret of [first.accessToken,first.refreshToken,second.accessToken,second.refreshToken])expect(JSON.stringify(rows)).not.toContain(secret);
 });
 it("denies offboarding and explicit disconnect",async()=>{
  const f=await fixture();
  const first=(await f.keys.provision(owner.userId,f.connectionId,1))!;
  f.offboard();
  expect(await f.keys.authenticate(first.accessToken)).toBeNull();
  expect(await f.keys.refresh(first.refreshToken)).toBeNull();
  await revokePilotConnection(f.store,owner,f.connectionId,f.now);
  expect(await f.keys.refresh(first.refreshToken)).toBeNull();
  await pg.exec("reset role; set role authenticated;");
  await expect(pg.query("select * from dpg_agent_private.renewable_credentials")).rejects.toThrow();
 });
});

it("reads only employee-owned tasks using durable credentials without a browser session or metadata task grant",async()=>{
 await pg.exec(`reset role;
  create schema auth;
  create table auth.users(id uuid,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
  create table auth.sessions(id uuid,user_id uuid,not_after timestamptz,created_at timestamptz);
  create table public.profiles(id uuid primary key,is_active boolean not null);
  create table public.user_roles(user_id uuid,role text);
  create table public.tasks(id uuid primary key,title text,assigned_to uuid,status text,priority text,due_at timestamptz,related_type text,related_id uuid,related_label text);
  alter table auth.users enable row level security;
  alter table auth.sessions enable row level security;
  alter table public.profiles enable row level security;
  alter table public.user_roles enable row level security;
  alter table public.tasks enable row level security;`);
 for(const name of ["0024_agent_session_grants","0025_agent_owner_visibility","0031_agent_employee_enrollment","0037_agent_durable_work_bridge"]){
  await pg.exec(readFileSync(new URL("../../../drizzle/migrations/"+name+".sql",import.meta.url),"utf8"));
 }
 const employee=randomUUID(),other=randomUUID();
 await pg.query("insert into auth.users(id) values($1),($2)",[employee,other]);
 await pg.query("insert into public.profiles values($1,true),($2,true)",[employee,other]);
 await pg.query("insert into public.user_roles values($1,'field'),($2,'field')",[employee,other]);
 await pg.query("insert into dpg_agent_private.enrolled_employees(employee_id,enabled) values($1,true),($2,true)",[employee,other]);
 await pg.query("insert into public.tasks(id,title,assigned_to,status,priority) values($1,'My assignment',$2,'OPEN','HIGH'),($3,'Other employee assignment',$4,'OPEN','HIGH'),($5,'Completed',$2,'COMPLETED','HIGH')",[randomUUID(),employee,randomUUID(),other,randomUUID()]);
 await pg.exec("set role dpg_agent_metadata");
 const actor={userId:employee,roles:["field"],active:true};
 const store=createPersistentConnectionStore(db);
 const issued=await provisionPilotConnection(store,actor,{provider:"other",label:"Durable field",scopes:["work.read"],expiresAt:Date.now()+3600000},Date.now(),true);
 const id=issued.connection.id;
 const consent=createDurableConsentStore(db);
 expect(await consent.grant({employeeId:employee,connectionId:id,securityRevision:1,approvedScopes:["work.read"],allowedScopes:["work.read"]})).toBe(true);
 const lookup=createDurableEmployeeLookup(owner.userId,true,["my_work_summary"]);
 const keys=createRenewableCredentialStore(db,lookup);
 const first=(await keys.provision(employee,id,1))!;
 const read=createDurableWorkBridge(db,keys,["my_work_summary"]);
 expect(await read(first.refreshToken,{})).toBeNull();
 expect(await read(first.accessToken,{employeeId:other})).toBeNull();
 expect(await createDurableWorkBridge(db,keys,[])(first.accessToken,{})).toBeNull();
 expect(await read(first.accessToken,{})).toMatchObject({status:"completed",result:{open:1,attention:[{title:"My assignment"}]}});
 const audit=await db.query("select employee_id,operation,phase from dpg_agent_private.execution_events where connection_id=$1 order by id",[id]);
 expect(audit).toEqual([{employee_id:employee,operation:"my_work_summary",phase:"started"},{employee_id:employee,operation:"my_work_summary",phase:"completed"}]);
 await expect(db.query("select * from public.tasks",[])).rejects.toThrow();
 await expect(db.query("update public.tasks set title='Not allowed' returning id",[])).rejects.toThrow();
 const second=(await keys.refresh(first.refreshToken))!;
 expect(await read(first.accessToken,{})).toBeNull();
 expect(await read(second.accessToken,{})).toMatchObject({result:{open:1}});
 await pg.exec("reset role");
 await pg.query("update dpg_agent_private.enrolled_employees set enabled=false where employee_id=$1",[employee]);
 await pg.exec("set role dpg_agent_metadata");
 expect(await read(second.accessToken,{})).toBeNull();
 await pg.exec("reset role; set role authenticated");
 await expect(pg.query("select dpg_agent_private.read_durable_my_work($1,$2,$3)",[randomUUID(),"0".repeat(64),randomUUID()])).rejects.toThrow();
});

describe("OAuth code storage and credential binding",()=>{
 const clientId="fixture-client",redirect="https://client.invalid/callback",resource="https://dpg.invalid/api/mcp/v2";
 const verifier="dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
 const challenge="E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
 const request=()=>new URLSearchParams({client_id:clientId,redirect_uri:redirect,resource,state:"fixture-state",code_challenge:challenge,code_challenge_method:"S256",response_type:"code",scope:"work.read"});
 const redeem=(code:string)=>new URLSearchParams({grant_type:"authorization_code",code,client_id:clientId,redirect_uri:redirect,resource,code_verifier:verifier});
 const employeeLookup=async(_tx:MetadataSql,userId:string)=>({userId,active:true,enrolled:true,allowedScopes:["work.read"]});
 function fixture(fail=false){
  const keys=createRenewableCredentialStore(db,employeeLookup);
  const codes=createOAuthCodeStore(db,{clients:[{id:clientId,redirectUris:[redirect]}],resource,issue:async(tx,employeeId)=>{
   const scoped:MetadataDatabase={query:(statement,parameters)=>tx.query(statement,parameters),transaction:run=>run(tx)};
   const id=randomUUID();
   await tx.query("insert into dpg_agent_private.connections(id,employee_id,provider,label,scopes,status,expires_at) values($1::uuid,$2::uuid,'other','OAuth fixture',ARRAY['work.read'],'active',now()+interval '30 days') returning id",[id,employeeId]);
   if(!await createDurableConsentStore(scoped).grant({employeeId,connectionId:id,securityRevision:1,approvedScopes:["work.read"],allowedScopes:["work.read"]}))throw Error("Grant failed");
   const issued=await createRenewableCredentialStore(scoped,employeeLookup).provision(employeeId,id,1);
   if(!issued||fail)throw Error("Fixture issuance failed");
   return {connectionId:id,accessToken:issued.accessToken,refreshToken:issued.refreshToken,expiresAt:issued.expiresAt,generation:issued.generation};
  }});
  return {codes,keys};
 }
 it("consumes exactly once, restricts the audience/client and revokes verified code replay",async()=>{
  const {codes,keys}=fixture();
  const approval=(await codes.approve(request(),owner.userId))!;
  const p=redeem(approval.code);
  const bad=new URLSearchParams(p);bad.set("code_verifier","a".repeat(43));
  expect(await codes.exchange(bad)).toBeNull();
  const first=(await codes.exchange(p))!;
  expect(first.generation).toBe(1);
  expect(await keys.authenticate(first.accessToken)).toBeNull();
  expect(await keys.authenticate(first.accessToken,resource+"/")).toBeNull();
  expect(await keys.authenticate(first.accessToken,resource)).toMatchObject({employeeId:owner.userId,connectionId:first.connectionId});
  expect(await keys.refresh(first.refreshToken)).toBeNull();
  expect(await keys.refresh(first.refreshToken,{clientId:"other",resource})).toBeNull();
  const next=(await keys.refresh(first.refreshToken,{clientId,resource}))!;
  expect(next.generation).toBe(2);
  expect(await codes.exchange(bad)).toBeNull();
  expect(await keys.authenticate(next.accessToken,resource)).not.toBeNull();
  expect(await codes.exchange(p)).toBeNull();
  expect(await keys.authenticate(next.accessToken,resource)).toBeNull();
  const rows=await db.query("select digest,consumed_at,connection_id from dpg_agent_private.oauth_authorization_codes",[]);
  expect(rows).toHaveLength(1);expect(JSON.stringify(rows)).not.toContain(approval.code);
  expect(await createPersistentConnectionStore(db).findByConnectionId(first.connectionId)).toMatchObject({status:"revoked",revision:2});
 });
 it("rolls back connection and code consumption when issuance fails",async()=>{
  const {codes}=fixture(true);
  const approval=(await codes.approve(request(),owner.userId))!;
  await expect(codes.exchange(redeem(approval.code))).rejects.toThrow();
  expect(await db.query("select id from dpg_agent_private.connections",[])).toEqual([]);
  expect(await db.query("select consumed_at,connection_id from dpg_agent_private.oauth_authorization_codes",[])).toEqual([{consumed_at:null,connection_id:null}]);
  await pg.exec("reset role; set role authenticated");
  await expect(pg.query("select * from dpg_agent_private.oauth_authorization_codes")).rejects.toThrow();
 });
});

describe("browser-bound OAuth pending authorization",()=>{
 const resource="https://dpg.invalid/api/mcp/v2",clientId="fixture-client",redirect="https://client.invalid/callback";
 const clients=[{id:clientId,redirectUris:[redirect]}];
 const request=()=>new URLSearchParams({client_id:clientId,redirect_uri:redirect,resource,state:"original-state",code_challenge:"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",code_challenge_method:"S256",response_type:"code",scope:"work.read"});
 const human={employeeId:owner.userId,sessionId:randomUUID()};
 function fixture(){
  const store=createPendingAuthorizationStore(db,{clients,resource,approve:(tx,params,employee)=>{
   const scoped:MetadataDatabase={query:(statement,parameters)=>tx.query(statement,parameters),transaction:run=>run(tx)};
   return createOAuthCodeStore(scoped,{clients,resource,issue:async()=>null}).approve(params,employee);
  }});
  return store;
 }
 it("binds the original browser and employee session, preserves exact redirect and consumes once",async()=>{
  const store=fixture(),pending=(await store.begin(request()))!;
  expect(await store.review(pending.id,"A".repeat(43),human)).toBeNull();
  expect(await store.decide(pending.id,pending.browserSecret,human,"approved")).toBeNull();
  expect(await store.review(pending.id,pending.browserSecret,human)).toEqual({clientId,resource,redirectUri:redirect,scope:"work.read"});
  expect(await store.review(pending.id,pending.browserSecret,{...human,sessionId:randomUUID()})).toBeNull();
  expect(await store.decide(pending.id,pending.browserSecret,{...human,employeeId:randomUUID()},"approved")).toBeNull();
  const approved=await store.decide(pending.id,pending.browserSecret,human,"approved");
  const callback=new URL(approved!.redirectTo);
  expect(callback.origin+callback.pathname).toBe(redirect);
  expect(callback.searchParams.get("state")).toBe("original-state");
  expect(callback.searchParams.get("code")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(await store.decide(pending.id,pending.browserSecret,human,"approved")).toBeNull();
  expect(await db.query("select digest from dpg_agent_private.oauth_authorization_codes",[])).toHaveLength(1);
  expect(JSON.stringify(await db.query("select browser_digest from dpg_agent_private.oauth_pending_authorizations",[]))).not.toContain(pending.browserSecret);
 });
 it("denial creates no code; expired requests and other clients are rejected",async()=>{
  const store=fixture(),pending=(await store.begin(request()))!;
  await store.review(pending.id,pending.browserSecret,human);
  const denied=await store.decide(pending.id,pending.browserSecret,human,"denied");
  expect(new URL(denied!.redirectTo).searchParams.get("error")).toBe("access_denied");
  expect(await db.query("select digest from dpg_agent_private.oauth_authorization_codes",[])).toEqual([]);
  const changed=request();changed.set("redirect_uri","https://wrong.invalid/");
  expect(await store.begin(changed)).toBeNull();
  const expired=(await store.begin(request()))!;
  await pg.exec("reset role");
  await pg.query("update dpg_agent_private.oauth_pending_authorizations set created_at=now()-interval '11 minutes',expires_at=now()-interval '1 minute' where id=$1",[expired.id]);
  await pg.exec("set role dpg_agent_metadata");
  expect(await store.review(expired.id,expired.browserSecret,human)).toBeNull();
  await pg.exec("reset role; set role authenticated");
  await expect(pg.query("select * from dpg_agent_private.oauth_pending_authorizations")).rejects.toThrow();
 });
});
