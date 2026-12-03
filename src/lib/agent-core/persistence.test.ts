import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID, randomBytes } from "node:crypto";
import { sealDelegation, unsealDelegation } from "./delegation-crypto.server";
import { createPersistentConnectionStore, createPersistentAuditSink, createPersistentRequestBudget, createPersistentDelegationStore, purgeExpiredDelegations, type MetadataSql, type MetadataDatabase } from "./persistence.server";
import { provisionPilotConnection, authenticatePilotConnection, rotatePilotCredential, revokePilotConnection } from "./connections.server";

const schema = readFileSync(new URL("../../../docs/agent-os/agent-persistence-draft.sql", import.meta.url), "utf8");
const owner = { userId: randomUUID(), roles: ["owner_admin"], active: true };
const lookup = async () => owner;
let pg: PGlite;
let db: MetadataDatabase;
beforeEach(async () => {
  pg = new PGlite();
  await pg.exec("create role anon; create role authenticated;");
  await pg.exec(schema);
  // Exercise the actual non-owner runtime role with RLS enabled.
  await pg.exec("set role dpg_agent_metadata;");
  const adapt = (client: Pick<PGlite, "query">): MetadataSql => ({
    async query<T extends object>(statement: string, parameters: readonly (string | number | null | readonly string[])[]) {
      const result = await client.query<T>(statement, [...parameters]);
      return result.rows;
    },
  });
  db = { ...adapt(pg), transaction: run => pg.transaction(tx => run(adapt(tx))) };
});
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
