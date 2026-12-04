import { createPersistentAuditSink, createPersistentConnectionStore, createPersistentDelegationStore, createPersistentRequestBudget, type MetadataDatabase } from "./persistence.server";
import { createDelegatedEmployeeContext } from "./delegation.server";
import { listPilotTools, runPilotTool, type AgentSessionDependencies } from "./agent-session.server";
import { createOperatorHandler } from "./operator-http.server";
import { createMcpHandler } from "./mcp-http.server";
import type { EmployeeLookup } from "./connections.server";

/** Explicit dependency composition; does not self-register or load secrets. */
export function createPilotRuntime(input: {
  db: MetadataDatabase;
  encryptionKey: string;
  employeeLookup: EmployeeLookup;
  isSessionActive: (employeeId: string, sessionId: string) => Promise<boolean>;
  reviewedTools: readonly string[];
  allowedOrigins: readonly string[];
  allowRequest: (request: Request) => Promise<boolean>;
}) {
  const connections = createPersistentConnectionStore(input.db);
  const delegations = createPersistentDelegationStore(input.db);
  const delegation = { connections, delegations, encryptionKey: input.encryptionKey, isSessionActive: input.isSessionActive };
  const sessions: AgentSessionDependencies = { store: connections, employeeLookup: input.employeeLookup,
    employeeContext: createDelegatedEmployeeContext(delegation), audit: createPersistentAuditSink(input.db),
    reserveRequest: createPersistentRequestBudget(input.db), reviewedTools: [...input.reviewedTools] };
  return { connections, delegation, sessions,
    operator: createOperatorHandler({ sessions, allowRequest: input.allowRequest }),
    mcp: createMcpHandler({ allowedOrigins: input.allowedOrigins, allowRequest: input.allowRequest,
      list: token => listPilotTools(sessions, token), call: (token, name, args) => runPilotTool(sessions, token, name, args) }) };
}
