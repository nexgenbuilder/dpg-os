import {TASK_ACTION_TOOLS} from "./external-task-contract";
import {executeExternalTaskTool,permitsTaskRequests} from "./external-task.server";
import {hasEmployeeOperation,recognizedRoles} from "./employee-packs";
import { authenticatePilotConnection, type ConnectionStore, type EmployeeLookup } from "./connections.server";
import type { BusinessOperationContext } from "./context.server";
import { buildBusinessOperations } from "./operations.server";
import { discoverGrantedReads,discoverGrantedDrafts,executeGrantedDraft, executeGrantedRead, type AuditSink } from "./executor.server";
import {isRehearsalDraft} from "./rehearsal-operations.server";
import type {createOwnerPreviewRegistry} from "./owner-preview.server";
import { operationInputSchema } from "./tool-schema";

/**
 * Server-only dependencies. employeeContext MUST validate a delegated RLS session
 * for that employee; it must not use a service-role client or accept request claims.
 * This interface does not itself implement Supabase token exchange.
 */
export type AgentSessionDependencies = {
  store: ConnectionStore;
  ownerPreviewRegistry?:ReturnType<typeof createOwnerPreviewRegistry>;
  employeeLookup: EmployeeLookup;
  employeeContext: (employeeId: string, connectionId: string) => Promise<BusinessOperationContext | null>;
  audit: AuditSink;
  reserveRequest: (connectionId: string, employeeId: string) => Promise<boolean>;
  /** Explicit staging-reviewed operation allowlist; empty means no operations. */
  reviewedTools: readonly string[];
  teamMode?: boolean;
  taskActionsEnabled?: boolean;
  recordContact?: (connectionId:string,employeeId:string,revision:number)=>Promise<void>;
};
export async function openPilotSession(deps: AgentSessionDependencies, credential: unknown) {
  const grant = await authenticatePilotConnection(deps.store, deps.employeeLookup, credential,Date.now(),deps.teamMode===true);
  if (!grant) return null;
  if(deps.ownerPreviewRegistry){
    if(deps.teamMode)return null;
    const registry=await deps.ownerPreviewRegistry(grant,credential);
    if(!registry||!await deps.reserveRequest(grant.connectionId,grant.employeeId))return null;
    const employee=await deps.employeeLookup(grant.employeeId);
    if(!employee?.active||employee.userId!==grant.employeeId||!employee.roles.includes("owner_admin"))return null;
    const roles=recognizedRoles(employee.roles);
    return {grant,registry:Object.fromEntries(Object.entries(registry).filter(([name])=>hasEmployeeOperation(roles,name))),roles,context:null};
  }
  const context = await deps.employeeContext(grant.employeeId, grant.connectionId);
  if (!context || context.userId !== grant.employeeId || !(deps.teamMode?recognizedRoles(context.roles).length>0:context.roles.includes("owner_admin") && context.isAdmin)) return null;
  if (!(await deps.reserveRequest(grant.connectionId, grant.employeeId))) return null;
  const employee=await deps.employeeLookup(grant.employeeId);
  if(!employee?.active||employee.userId!==grant.employeeId)return null;
  const roles=recognizedRoles(context.roles).filter(r=>employee.roles.includes(r));
  if(!roles.length)return null;
  const effectiveContext={...context,roles,isAdmin:roles.includes("owner_admin")};
  const registry = Object.fromEntries(Object.entries(buildBusinessOperations(effectiveContext))
    .filter(([name, operation]) => deps.reviewedTools.includes(name) && hasEmployeeOperation(roles,name) && (!("needsApproval" in operation) || operation.needsApproval !== true)));
  return { grant, registry, roles,context:effectiveContext };
}
export function describePilotTools(deps: AgentSessionDependencies, session: NonNullable<Awaited<ReturnType<typeof openPilotSession>>>) {
  const tools = [...discoverGrantedReads(session.registry, session.grant.scopes),...(deps.ownerPreviewRegistry?discoverGrantedDrafts(session.registry,session.grant.scopes):[])].map(tool => {
    const operation = session.registry[tool.name];
    if (!operation) throw new Error("Missing operation definition.");
    return { ...tool, inputSchema: operationInputSchema(operation.inputSchema) };
  });
  const actions=session.context&&deps.taskActionsEnabled&&permitsTaskRequests(session.roles,session.grant.scopes)?TASK_ACTION_TOOLS.map(t=>({...t,version:"1.0.0",inputSchema:operationInputSchema(t.inputSchema)})):[];
  return [...tools,...actions].map(t=>({...t,input_schema:t.inputSchema,approval_level:t.risk==="approval"?"approval-required":"safe-zone"}));
}
export async function listPilotTools(deps: AgentSessionDependencies, credential: unknown) {
  const session = await openPilotSession(deps, credential);
  if (!session) return null;
  const tools=describePilotTools(deps,session);
  if(deps.recordContact)await deps.recordContact(session.grant.connectionId,session.grant.employeeId,session.grant.revision);
  return tools;
}
export async function runPilotTool(deps: AgentSessionDependencies, credential: unknown, name: string, input: unknown) {
  // Re-authenticate and rebuild the employee-scoped registry on every operation.
  const session = await openPilotSession(deps, credential);
  if (!session) return null;
  const taskAction=!!session.context&&deps.taskActionsEnabled===true&&TASK_ACTION_TOOLS.some(t=>t.name===name);
  const policyName=taskAction?"create_task":name;
  const result = taskAction&&session.context?await executeExternalTaskTool(session.context,session.grant,name,input,deps.audit):deps.ownerPreviewRegistry&&isRehearsalDraft(name)?await executeGrantedDraft(session.registry,session.grant,name,input,deps.audit):await executeGrantedRead(session.registry, session.grant, name, input, deps.audit);
  // A credential revoked, rotated or demoted during an in-flight read must not
  // receive the result. This cannot cancel an already executed database read.
  const current = await authenticatePilotConnection(deps.store, deps.employeeLookup, credential,Date.now(),deps.teamMode===true);
  if (!current || current.connectionId !== session.grant.connectionId || current.employeeId !== session.grant.employeeId ||
      current.revision !== session.grant.revision || [...current.scopes].sort().join("|") !== [...session.grant.scopes].sort().join("|")) return null;
  if(deps.ownerPreviewRegistry){
    const registry=await deps.ownerPreviewRegistry(current,credential);
    const employee=await deps.employeeLookup(current.employeeId);
    if(!registry||!employee?.active||employee.userId!==current.employeeId||!employee.roles.includes("owner_admin")||recognizedRoles(employee.roles).join("|")!==session.roles.join("|")||(result.status==="completed"&&(!Object.hasOwn(registry,name)||!hasEmployeeOperation(employee.roles,name))))return null;
    if(result.status==="completed"&&deps.recordContact)await deps.recordContact(current.connectionId,current.employeeId,current.revision);
    return {...result,generated_at:new Date().toISOString(),data_source:"seed"};
  }
  const finalContext = await deps.employeeContext(current.employeeId, current.connectionId);
  if (!finalContext || finalContext.userId !== current.employeeId || !(deps.teamMode?recognizedRoles(finalContext.roles).length>0:finalContext.isAdmin && finalContext.roles.includes("owner_admin")) || (result.status==="completed"&&!hasEmployeeOperation(finalContext.roles,policyName))) return null;
  const employee=await deps.employeeLookup(current.employeeId);
  if(!employee?.active||employee.userId!==current.employeeId||(result.status==="completed"&&!hasEmployeeOperation(employee.roles,policyName)))return null;
  const finalRoles=recognizedRoles(finalContext.roles).filter(r=>employee.roles.includes(r));
  if(finalRoles.join("|")!==session.roles.join("|") || (result.status==="completed"&&!hasEmployeeOperation(finalRoles,policyName)))return null;
  if(result.status==="completed"&&deps.recordContact)await deps.recordContact(current.connectionId,current.employeeId,current.revision);
  return result;
}
