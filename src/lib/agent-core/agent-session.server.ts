import { authenticatePilotConnection, type ConnectionStore, type EmployeeLookup } from "./connections.server";
import type { BusinessOperationContext } from "./context.server";
import { buildBusinessOperations } from "./operations.server";
import { discoverGrantedReads, executeGrantedRead, type AuditSink } from "./executor.server";
import { operationInputSchema } from "./tool-schema";

/**
 * Server-only dependencies. employeeContext MUST validate a delegated RLS session
 * for that employee; it must not use a service-role client or accept request claims.
 * This interface does not itself implement Supabase token exchange.
 */
export type AgentSessionDependencies = {
  store: ConnectionStore;
  employeeLookup: EmployeeLookup;
  employeeContext: (employeeId: string, connectionId: string) => Promise<BusinessOperationContext | null>;
  audit: AuditSink;
  reserveRequest: (connectionId: string, employeeId: string) => Promise<boolean>;
  /** Explicit staging-reviewed operation allowlist; empty means no operations. */
  reviewedTools: readonly string[];
};
export async function openPilotSession(deps: AgentSessionDependencies, credential: unknown) {
  const grant = await authenticatePilotConnection(deps.store, deps.employeeLookup, credential);
  if (!grant) return null;
  const context = await deps.employeeContext(grant.employeeId, grant.connectionId);
  if (!context || context.userId !== grant.employeeId || !context.roles.includes("owner_admin") || !context.isAdmin) return null;
  if (!(await deps.reserveRequest(grant.connectionId, grant.employeeId))) return null;
  const registry = Object.fromEntries(Object.entries(buildBusinessOperations(context))
    .filter(([name, operation]) => deps.reviewedTools.includes(name) && (!("needsApproval" in operation) || operation.needsApproval !== true)));
  return { grant, registry };
}
export async function listPilotTools(deps: AgentSessionDependencies, credential: unknown) {
  const session = await openPilotSession(deps, credential);
  if (!session) return null;
  const tools = discoverGrantedReads(session.registry, session.grant.scopes).map(tool => {
    const operation = session.registry[tool.name];
    if (!operation) throw new Error("Missing operation definition.");
    return { ...tool, inputSchema: operationInputSchema(operation.inputSchema) };
  });
  return tools;
}
export async function runPilotTool(deps: AgentSessionDependencies, credential: unknown, name: string, input: unknown) {
  // Re-authenticate and rebuild the employee-scoped registry on every operation.
  const session = await openPilotSession(deps, credential);
  if (!session) return null;
  const result = await executeGrantedRead(session.registry, session.grant, name, input, deps.audit);
  // A credential revoked, rotated or demoted during an in-flight read must not
  // receive the result. This cannot cancel an already executed database read.
  const current = await authenticatePilotConnection(deps.store, deps.employeeLookup, credential);
  if (!current || current.connectionId !== session.grant.connectionId || current.employeeId !== session.grant.employeeId ||
      current.revision !== session.grant.revision || [...current.scopes].sort().join("|") !== [...session.grant.scopes].sort().join("|")) return null;
  const finalContext = await deps.employeeContext(current.employeeId, current.connectionId);
  if (!finalContext || finalContext.userId !== current.employeeId || !finalContext.isAdmin || !finalContext.roles.includes("owner_admin")) return null;
  return result;
}
