import {createAgentDiscoveryHandler,OWNER_MCP_INSTRUCTIONS} from "./agent-bootstrap.server";
import {createOwnerPreviewStore,createOwnerPreviewAuthorizer,createOwnerPreviewScopeExpander,createOwnerPreviewRegistry} from "./owner-preview.server";
import {isDurableConnection,type OAuthStatusConfig} from "./durable-status.server";
import {createDurableRuntime} from "./durable-runtime.server";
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
  streamlined?: boolean;
  taskActionsEnabled?: boolean;
  companyAdminOwnerId?:string;
  durableOwnerId?:string;
  oauthStatus?:OAuthStatusConfig;
  allowedOrigins: readonly string[];
  allowRequest: (request: Request) => Promise<boolean>;
  verifyHumanMutation: (request: Request, employeeId: string, sessionId: string) => Promise<boolean>;
}) {
  const streamlined=input.streamlined===true&&!input.teamMode;
  const connections = streamlined?createOwnerPreviewStore(input.db):createPersistentConnectionStore(input.db);
  const delegations = createPersistentDelegationStore(input.db);
  const delegation = { connections, delegations, encryptionKey: input.encryptionKey, isSessionActive: input.isSessionActive, teamMode:input.teamMode===true };
  const sessions: AgentSessionDependencies = { store: connections, employeeLookup: input.employeeLookup,
    ...(streamlined?{ownerPreviewRegistry:createOwnerPreviewRegistry(input.db,input.reviewedTools)}:{}),
    employeeContext: createDelegatedEmployeeContext(delegation), audit: createPersistentAuditSink(input.db),
    recordContact:createConnectionContactRecorder(input.db), reserveRequest: createPersistentRequestBudget(input.db), reviewedTools: [...input.reviewedTools],teamMode:input.teamMode===true,taskActionsEnabled:input.taskActionsEnabled===true };
  const durable=input.durableOwnerId&&input.teamMode&&input.reviewedTools.includes("my_work_summary")?createDurableRuntime({db:input.db,ownerId:input.durableOwnerId,teamMode:true,reviewedTools:input.reviewedTools,allowedOrigins:input.allowedOrigins,allowRequest:input.allowRequest}):undefined;
  return { connections, delegation, sessions,...(streamlined&&input.allowedOrigins[0]?{discovery:createAgentDiscoveryHandler({origin:input.allowedOrigins[0],sessions,allowRequest:input.allowRequest})}:{}),...(durable ? {durable:durable.operator, durableMcp:durable.mcp} : {}),
    center: createAgentCenterHandler({ delegation, reader: createAgentCenterReader(input.db,input.oauthStatus,streamlined),
      ...(streamlined?{ownerPreviewAuthorize:createOwnerPreviewAuthorizer(input.db),ownerPreviewExpandScopes:createOwnerPreviewScopeExpander(input.db)}:{}), employeeLookup: input.employeeLookup,
      allowedOrigins: input.allowedOrigins, allowRequest: input.allowRequest, verifyHumanMutation: input.verifyHumanMutation,
      ...(durable ? {durableRuntime:durable} : {}),nativeOAuthEnabled:!!input.oauthStatus,isDurableConnection:(id,employee)=>isDurableConnection(input.db,id,employee),reviewedTools: input.reviewedTools,...(input.companyAdminOwnerId && input.teamMode ? {companyAdmin:createCompanyAgentAdmin(input.db,input.companyAdminOwnerId,input.oauthStatus)} : {}),teamMode:input.teamMode===true,taskActionsEnabled:input.taskActionsEnabled===true }),
    operator: createOperatorHandler({ sessions, allowRequest: input.allowRequest }),
    mcp: createMcpHandler({ allowedOrigins: input.allowedOrigins, allowRequest: input.allowRequest,
      list: token => listPilotTools(sessions, token), call: (token, name, args) => runPilotTool(sessions, token, name, args) },streamlined?{instructions:OWNER_MCP_INSTRUCTIONS}:{}) };
}
