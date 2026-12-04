import {TASK_PROPOSAL_SCOPE} from "./external-task-contract";
import { recognizedRoles } from "./employee-packs";
import { randomUUID } from "node:crypto";
import { createAgentCredential, matchCredentialDigest, parseAgentCredential } from "./credentials.server";
import { OPERATION_METADATA } from "./metadata";

export const PILOT_MAX_CREDENTIAL_MS = 30 * 24 * 60 * 60 * 1000;
export type ConnectionStatus = "active" | "suspended" | "revoked";
export type AgentConnection = {
  id: string;
  employeeId: string;
  provider: "muse" | "dots" | "claude" | "other";
  label: string;
  scopes: readonly string[];
  status: ConnectionStatus;
  expiresAt: number;
  revision: number;
};
export type AgentCredentialRecord = {
  id: string; connectionId: string; digest: string; expiresAt: number; revokedAt: number | null;
};
export type ConnectionRecord = { connection: AgentConnection; credential: AgentCredentialRecord };
export type VerifiedEmployee = { userId: string; roles: readonly string[]; active: boolean };
export interface ConnectionStore {
  /** Must commit both rows atomically; reject duplicate IDs. */
  create(record: ConnectionRecord): Promise<void>;
  /** Must read the credential and current connection together, never from a stale cache. */
  findByCredentialId(id: string): Promise<ConnectionRecord | null>;
  /** Atomic compare-and-set; revoke every credential with the connection. */
  revoke(connectionId: string, employeeId: string, expectedRevision: number, now: number): Promise<boolean>;
  /** Atomic compare-and-set; invalidate old credentials and persist the new one together. */
  rotate(connectionId: string, employeeId: string, expectedRevision: number, credential: AgentCredentialRecord, now: number): Promise<boolean>;
  findByConnectionId(id: string): Promise<AgentConnection | null>;
}
export type EmployeeLookup = (employeeId: string) => Promise<VerifiedEmployee | null>;

const readScopes = new Set<string>(Object.values(OPERATION_METADATA)
  .filter(op => op.risk !== "approval").flatMap(op => [...op.scopes]));
readScopes.add(TASK_PROPOSAL_SCOPE);
const providers = new Set(["muse", "dots", "claude", "other"]);
export function isEligibleEmployee(employee: VerifiedEmployee | null, teamMode=false): employee is VerifiedEmployee {
  return !!employee?.active && !!employee.userId && (teamMode?recognizedRoles(employee.roles).length>0:employee.roles.includes("owner_admin"));
}
function expiry(now: number, expiresAt: number) {
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(expiresAt) ||
      expiresAt <= now || expiresAt - now > PILOT_MAX_CREDENTIAL_MS) {
    throw new Error("Choose a credential expiry within the next 30 days.");
  }
}
function scopesForPilot(scopes: readonly string[]): string[] {
  if (!scopes.length || scopes.some(scope => !readScopes.has(scope))) throw new Error("Connections require explicit reviewed read or task-proposal scopes.");
  return [...new Set(scopes)].sort();
}
/** Only call from a verified human session, never from an agent request. */
export async function provisionPilotConnection(store: ConnectionStore, actor: VerifiedEmployee, input: {
  provider: AgentConnection["provider"]; label: string; scopes: readonly string[]; expiresAt: number;
}, now = Date.now(), teamMode=false) {
  if (!isEligibleEmployee(actor,teamMode)) throw new Error("Connection setup requires an eligible active employee account.");
  if (!providers.has(input.provider) || !input.label.trim() || input.label.trim().length > 100) throw new Error("Invalid connection label or provider.");
  expiry(now, input.expiresAt);
  const scopes = scopesForPilot(input.scopes);
  const issued = createAgentCredential();
  const connection: AgentConnection = {
    id: randomUUID(), employeeId: actor.userId, provider: input.provider,
    label: input.label.trim(), scopes, status: "active", expiresAt: input.expiresAt, revision: 1,
  };
  await store.create({ connection, credential: {
    id: issued.credentialId, connectionId: connection.id, digest: issued.digest,
    expiresAt: input.expiresAt, revokedAt: null,
  } });
  // Return the opaque token once to the verified human. No plaintext in storage.
  return { connection, token: issued.token };
}

/** Resolve current identity and scopes from trusted storage, not request claims. */
export async function authenticatePilotConnection(store: ConnectionStore, lookup: EmployeeLookup, token: unknown, now = Date.now(), teamMode=false) {
  const parsed = parseAgentCredential(token);
  if (!parsed || !Number.isSafeInteger(now)) return null;
  const record = await store.findByCredentialId(parsed.credentialId);
  if (!record) return null;
  const { connection, credential } = record;
  if (credential.id !== parsed.credentialId || credential.connectionId !== connection.id ||
      connection.status !== "active" || credential.revokedAt !== null ||
      !Number.isSafeInteger(connection.expiresAt) || !Number.isSafeInteger(credential.expiresAt) ||
      now >= connection.expiresAt || now >= credential.expiresAt ||
      !matchCredentialDigest(parsed.digest, credential.digest)) return null;
  const employee = await lookup(connection.employeeId);
  if (!isEligibleEmployee(employee,teamMode) || employee.userId !== connection.employeeId) return null;
  if (!connection.scopes.length || connection.scopes.some(scope => !readScopes.has(scope))) return null;
  return { connectionId: connection.id, employeeId: connection.employeeId, scopes: [...connection.scopes], provider: connection.provider, revision: connection.revision };
}

export async function revokePilotConnection(store: ConnectionStore, actor: VerifiedEmployee, id: string, now = Date.now(), teamMode=false) {
  if (!isEligibleEmployee(actor,teamMode)) return false;
  const connection = await store.findByConnectionId(id);
  if (!connection || connection.employeeId !== actor.userId || connection.status === "revoked") return false;
  return store.revoke(id, actor.userId, connection.revision, now);
}

export async function rotatePilotCredential(store: ConnectionStore, actor: VerifiedEmployee, id: string, expiresAt: number, now = Date.now(), teamMode=false) {
  if (!isEligibleEmployee(actor,teamMode)) throw new Error("Employee authorization required.");
  expiry(now, expiresAt);
  const connection = await store.findByConnectionId(id);
  if (!connection || connection.employeeId !== actor.userId || connection.status !== "active" ||
      connection.expiresAt <= now || expiresAt > connection.expiresAt) throw new Error("Connection cannot be rotated.");
  const issued = createAgentCredential();
  const ok = await store.rotate(id, actor.userId, connection.revision, {
    id: issued.credentialId, connectionId: id, digest: issued.digest, expiresAt, revokedAt: null,
  }, now);
  if (!ok) throw new Error("Connection changed; retry with its current state.");
  return { connectionId: id, token: issued.token };
}
