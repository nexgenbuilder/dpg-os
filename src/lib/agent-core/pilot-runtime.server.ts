import {createCompanyAgentAdmin} from "./company-agent-admin.server";
import {createConnectionContactRecorder} from "./connection-contact.server";
import { createPersistentAuditSink, createPersistentConnectionStore, createPersistentDelegationStore, createPersistentRequestBudget, type MetadataDatabase } from "./persistence.server";
import { createDelegatedEmployeeContext } from "./delegation.server";
import { listPilotTools, runPilotTool, type AgentSessionDependencies } from "./agent-session.server";
import { createOperatorHandler } from "./operator-http.server";
import { createMcpHandler } from "./mcp-http.server";
import { createAgentCenterHandler } from "./agent-center.server";
import { createAgentCenterReader } from "./agent-center-read.server";
import type { EmployeeLookup } from "./connections.server";

/** Explicit dependency composition; does not self-register or load secrets. */
export function createPilotRuntime(input: {
  db: MetadataDatabase;
  encryptionKey: string;
  employeeLookup: EmployeeLookup;
  isSessionActive: (employeeId: string, sessionId: string) => Promise<boolean>;
  reviewedTools: readonly string[];
  teamMode?: boolean;
  taskActionsEnabled?: boolean;
  companyAdminOwnerId?:string;
  allowedOrigins: readonly string[];
  allowRequest: (request: Request) => Promise<boolean>;
  verifyHumanMutation: (request: Request, employeeId: string, sessionId: string) => Promise<boolean>;
}) {
  const connections = createPersistentConnectionStore(input.db);
  const delegations = createPersistentDelegationStore(input.db);
  const delegation = { connections, delegations, encryptionKey: input.encryptionKey, isSessionActive: input.isSessionActive, teamMode:input.teamMode===true };
  const sessions: AgentSessionDependencies = { store: connections, employeeLookup: input.employeeLookup,
    employeeContext: createDelegatedEmployeeContext(delegation), audit: createPersistentAuditSink(input.db),
    recordContact:createConnectionContactRecorder(input.db), reserveRequest: createPersistentRequestBudget(input.db), reviewedTools: [...input.reviewedTools],teamMode:input.teamMode===true,taskActionsEnabled:input.taskActionsEnabled===true };
  return { connections, delegation, sessions,
    center: createAgentCenterHandler({ delegation, reader: createAgentCenterReader(input.db), employeeLookup: input.employeeLookup,
      allowedOrigins: input.allowedOrigins, allowRequest: input.allowRequest, verifyHumanMutation: input.verifyHumanMutation,
      reviewedTools: input.reviewedTools,companyAdmin:input.companyAdminOwnerId&&input.teamMode?createCompanyAgentAdmin(input.db,input.companyAdminOwnerId):undefined,teamMode:input.teamMode===true,taskActionsEnabled:input.taskActionsEnabled===true }),
    operator: createOperatorHandler({ sessions, allowRequest: input.allowRequest }),
    mcp: createMcpHandler({ allowedOrigins: input.allowedOrigins, allowRequest: input.allowRequest,
      list: token => listPilotTools(sessions, token), call: (token, name, args) => runPilotTool(sessions, token, name, args) }) };
}
