import { describe, expect, it } from "vitest";
import { authenticatePilotConnection, provisionPilotConnection, revokePilotConnection, rotatePilotCredential, type ConnectionRecord, type ConnectionStore } from "./connections.server";
import { createAgentCredential, parseAgentCredential, matchCredentialDigest } from "./credentials.server";

const now = 1_800_000_000_000;
const owner = { userId: "dave", roles: ["owner_admin"], active: true };
const input = { provider: "muse" as const, label: "Executive", scopes: ["crm.read", "projects.read"], expiresAt: now + 60000 };
const lookup = async () => owner;
function memoryStore() {
  let record: ConnectionRecord | null = null;
  const store: ConnectionStore = {
    async create(value) { record = value; },
    async findByCredentialId(id) { return record?.credential.id === id ? record : null; },
    async findByConnectionId(id) { return record?.connection.id === id ? record.connection : null; },
    async revoke(id, employeeId, revision, time) {
      if (!record || record.connection.id !== id || record.connection.employeeId !== employeeId || record.connection.revision !== revision) return false;
      record.connection = { ...record.connection, status: "revoked", revision: revision + 1 };
      record.credential = { ...record.credential, revokedAt: time };
      return true;
    },
    async rotate(id, employeeId, revision, next) {
      if (!record || record.connection.id !== id || record.connection.employeeId !== employeeId || record.connection.revision !== revision) return false;
      record.connection = { ...record.connection, revision: revision + 1 };
      record.credential = next;
      return true;
    },
  };
  return { store, stored: () => record };
}

describe("DPG owner read-only connection pilot", () => {
  it("generates unique opaque 256-bit credentials and rejects malformed tokens", () => {
    const a = createAgentCredential(), b = createAgentCredential();
    expect(a.token).not.toBe(b.token);
    expect(parseAgentCredential(a.token)?.digest).toBe(a.digest);
    expect(parseAgentCredential(a.token + "x")).toBeNull();
    expect(matchCredentialDigest(a.digest, b.digest)).toBe(false);
  });
  it("stores only the digest and derives the employee identity from the connection", async () => {
    const { store, stored } = memoryStore();
    const issued = await provisionPilotConnection(store, owner, input, now);
    expect(JSON.stringify(stored())).not.toContain(issued.token);
    expect(await authenticatePilotConnection(store, lookup, issued.token, now)).toMatchObject({ employeeId: "dave", scopes: input.scopes });
    expect(await authenticatePilotConnection(store, lookup, issued.token.slice(0, -1) + "!", now)).toBeNull();
  });
  it("requires active owner and rejects write scopes and excessive lifetime", async () => {
    const { store } = memoryStore();
    await expect(provisionPilotConnection(store, { ...owner, roles: ["field"] }, input, now)).rejects.toThrow();
    await expect(provisionPilotConnection(store, owner, { ...input, scopes: ["crm.write"] }, now)).rejects.toThrow();
    await expect(provisionPilotConnection(store, owner, { ...input, expiresAt: now + 31 * 86400000 }, now)).rejects.toThrow();
  });
  it("rejects expired, disabled, demoted or mismatched employees", async () => {
    const { store } = memoryStore();
    const issued = await provisionPilotConnection(store, owner, input, now);
    expect(await authenticatePilotConnection(store, lookup, issued.token, input.expiresAt)).toBeNull();
    for (const employee of [{ ...owner, active: false }, { ...owner, roles: ["field"] }, { ...owner, userId: "someone-else" }]) {
      expect(await authenticatePilotConnection(store, async () => employee, issued.token, now)).toBeNull();
    }
  });
  it("rotates and revokes credentials without affecting other employee accounts", async () => {
    const { store } = memoryStore();
    const issued = await provisionPilotConnection(store, owner, input, now);
    expect(await revokePilotConnection(store, { ...owner, userId: "other" }, issued.connection.id, now)).toBe(false);
    const rotated = await rotatePilotCredential(store, owner, issued.connection.id, now + 30000, now);
    expect(await authenticatePilotConnection(store, lookup, issued.token, now)).toBeNull();
    expect(await authenticatePilotConnection(store, lookup, rotated.token, now)).not.toBeNull();
    expect(await revokePilotConnection(store, owner, issued.connection.id, now)).toBe(true);
    expect(await authenticatePilotConnection(store, lookup, rotated.token, now)).toBeNull();
  });
});
