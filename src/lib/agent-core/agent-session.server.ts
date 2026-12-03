import { authenticatePilotConnection, type ConnectionStore, type EmployeeLookup } from "./connections.server";
import type { BusinessOperationContext } from "./context.server";
import { buildBusinessOperations } from "./operations.server";
import { discoverGrantedReads, executeGrantedRead, type AuditSink } from "./executor.server";

/**
 * Server-only dependencies. employeeContext MUST validate a delegated RLS session
 * for that employee; it must not use a service-role client or accept request claims.
 * This interface does not itself implement Supabase token exchange.
 */
export type AgentSessionDependencies = {
  store: ConnectionStore;
  employeeLookup: EmployeeLookup;
  employeeContext: (employeeId: string) => Promise<BusinessOperationContext | null>;
  audit: AuditSink;
};
export async function openPilotSession(deps: AgentSessionDependencies, credential: unknown) {
  const grant = await authenticatePilotConnection(deps.store, deps.employeeLookup, credential);
  if (!grant) return null;
  const context = await deps.employeeContext(grant.employeeId);
  if (!context || context.userId !== grant.employeeId || !context.roles.includes("owner_admin") || !context.isAdmin) return null;
  return { grant, registry: buildBusinessOperations(context) };
}
export async function listPilotTools(deps: AgentSessionDependencies, credential: unknown) {
  const session = await openPilotSession(deps, credential);
  return session ? discoverGrantedReads(session.registry, session.grant.scopes) : null;
}
export async function runPilotTool(deps: AgentSessionDependencies, credential: unknown, name: string, input: unknown) {
  // Re-authenticate and rebuild the employee-scoped registry on every operation.
  const session = await openPilotSession(deps, credential);
  if (!session) return null;
  return executeGrantedRead(session.registry, session.grant, name, input, deps.audit);
}
