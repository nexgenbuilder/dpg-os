import { recognizedRoles } from "./employee-packs";
import { readAssistantContext } from "../assistant/context.server";
import type { ConnectionStore } from "./connections.server";
import { MAX_DELEGATION_MS, readDelegationClaims, sealDelegation, unsealDelegation, type SealedDelegation } from "./delegation-crypto.server";

export interface DelegationStore {
  /** Atomically save only for active, unexpired connection owned by employeeId.
   * Reject stale connection revision. Do not store a refresh token. */
  save(record: SealedDelegation, expectedRevision: number): Promise<boolean>;
  find(connectionId: string, employeeId: string): Promise<SealedDelegation | null>;
}
export type DelegationDependencies = {
  connections: ConnectionStore;
  delegations: DelegationStore;
  encryptionKey: string;
  teamMode?: boolean;
  /** Server-side authoritative check: session belongs to user and has not been
   * revoked; check auth.sessions and account state via narrowly scoped backend.
   * Never implement this as a constant true or JWT claim alone. */
  isSessionActive: (employeeId: string, sessionId: string) => Promise<boolean>;
};
const bearer = (request: Request) => {
  const h = request.headers.get("authorization") ?? "";
  return /^Bearer [^\s]+$/i.test(h) ? h.slice(7) : null;
};
/** Must be called only by a human connection-management handler, after explicit
 * consent, same-origin protection and any required step-up authentication. */
export async function authorizeShortDelegation(deps: DelegationDependencies, humanRequest: Request, connectionId: string) {
  const token = bearer(humanRequest);
  if (!token) return false;
  const ctx = await readAssistantContext(humanRequest);
  const claims = readDelegationClaims(token);
  if (!claims || claims.employeeId !== ctx.userId || !(deps.teamMode?recognizedRoles(ctx.roles).length>0:ctx.roles.includes("owner_admin")) ||
      !(await deps.isSessionActive(ctx.userId, claims.sessionId))) return false;
  const connection = await deps.connections.findByConnectionId(connectionId);
  const now = Date.now();
  if (!connection || connection.employeeId !== ctx.userId || connection.status !== "active" || connection.expiresAt <= now) return false;
  const expiresAt = Math.min(claims.expiresAt, connection.expiresAt, now + MAX_DELEGATION_MS);
  if (expiresAt <= now) return false;
  const record = sealDelegation(token, { connectionId, employeeId: ctx.userId, sessionId: claims.sessionId, expiresAt }, deps.encryptionKey, now);
  return deps.delegations.save(record, connection.revision);
}
/** Access grant is selected by both connection and employee, not employee alone. */
export function createDelegatedEmployeeContext(deps: DelegationDependencies) {
  return async (employeeId: string, connectionId: string) => {
    const record = await deps.delegations.find(connectionId, employeeId);
    if (!record || record.employeeId !== employeeId || record.connectionId !== connectionId) return null;
    const token = unsealDelegation(record, deps.encryptionKey);
    if (!token) return null;
    const claims = readDelegationClaims(token);
    if (!claims || claims.employeeId !== employeeId || claims.sessionId !== record.sessionId ||
        claims.expiresAt <= Date.now() || !(await deps.isSessionActive(employeeId, record.sessionId))) return null;
    try {
      const ctx = await readAssistantContext(new Request("https://dpg.internal/delegation", { headers: { authorization: `Bearer ${token}` } }));
      return ctx.userId === employeeId && (deps.teamMode?recognizedRoles(ctx.roles).length>0:ctx.isAdmin && ctx.roles.includes("owner_admin")) ? ctx : null;
    } catch { return null; }
  };
}
