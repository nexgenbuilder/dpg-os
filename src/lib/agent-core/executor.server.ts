import { z } from "zod";
import { OPERATION_METADATA, type OperationName } from "./metadata";
import { OPERATOR_VERSION, type OperationRegistry } from "./registry";

export type Grant = { employeeId: string; connectionId: string; scopes: readonly string[] };
export type AuditEvent = { executionId: string; employeeId: string; connectionId: string; operation: string; phase: "started" | "completed" | "failed" };
export type AuditSink = (event: AuditEvent) => Promise<void>;
type FailureCode = "UNKNOWN_TOOL" | "FORBIDDEN" | "APPROVAL_REQUIRED" | "INVALID_INPUT" | "READ_FAILED" | "AUDIT_UNAVAILABLE";
export type ReadResult =
  | { version: string; executionId: string; status: "completed"; result: unknown }
  | { version: string; executionId: string; status: "rejected" | "failed"; error: { code: FailureCode; message: string } };

function metadata(name: string) {
  return Object.prototype.hasOwnProperty.call(OPERATION_METADATA, name)
    ? OPERATION_METADATA[name as OperationName] : undefined;
}
export function discoverGrantedReads(registry: OperationRegistry, scopes: readonly string[]) {
  return Object.entries(registry).flatMap(([name, operation]) => {
    const meta = metadata(name);
    if (!meta || operation.needsApproval || (meta.risk === "approval" || meta.risk==="draft") ||
        !meta.scopes.every(scope => scopes.includes(scope))) return [];
    return [{ name, version: OPERATOR_VERSION, description: operation.description, ...meta }];
  });
}

/**
 * Internal adapter contract only. The caller must verify the employee identity,
 * connection, current scopes, and matching RLS-bound registry before invocation.
 * No HTTP endpoint or durable audit implementation exists in this increment.
 */
export function discoverGrantedDrafts(registry:OperationRegistry,scopes:readonly string[]){
 return Object.entries(registry).flatMap(([name,operation])=>{
  const meta=metadata(name);
  if(!meta||meta.risk!=="draft"||operation.needsApproval||!meta.scopes.every(s=>scopes.includes(s)))return [];
  return [{name,version:OPERATOR_VERSION,description:operation.description,...meta,readOnlyHint:false as const}];
 });
}
export async function executeGrantedRead(registry:OperationRegistry,grant:Grant,name:string,input:unknown,audit:AuditSink){
 return executeGrantedOperation(registry,grant,name,input,audit,false);
}
export async function executeGrantedDraft(registry:OperationRegistry,grant:Grant,name:string,input:unknown,audit:AuditSink){
 return executeGrantedOperation(registry,grant,name,input,audit,true);
}
async function executeGrantedOperation(
  registry: OperationRegistry, grant: Grant, name: string, input: unknown, audit: AuditSink, draft: boolean,
): Promise<ReadResult> {
  const executionId = crypto.randomUUID();
  const fail = (code: FailureCode, message: string, status: "rejected" | "failed" = "rejected"): ReadResult =>
    ({ version: OPERATOR_VERSION, executionId, status, error: { code, message } });
  const meta = metadata(name);
  if (!meta || !Object.prototype.hasOwnProperty.call(registry, name))
    return fail("UNKNOWN_TOOL", "Unknown operation.");
  const operation = registry[name];
  if (!operation) return fail("UNKNOWN_TOOL", "Unknown operation.");
  if (operation.needsApproval || meta.risk === "approval" || (meta.risk==="draft")!==draft)
    return fail("APPROVAL_REQUIRED", "This operation is not available through the read path.");
  if (!grant.employeeId || !grant.connectionId || !meta.scopes.every(scope => grant.scopes.includes(scope)))
    return fail("FORBIDDEN", "The connection lacks the required scopes.");
  const event = { executionId, employeeId: grant.employeeId, connectionId: grant.connectionId, operation: name };
  try { await audit({ ...event, phase: "started" }); }
  catch { return fail("AUDIT_UNAVAILABLE", "Execution audit is unavailable.", "failed"); }
  try {
    const result = await operation.invoke(input, { toolCallId: executionId });
    try { await audit({ ...event, phase: "completed" }); }
    catch { return fail("AUDIT_UNAVAILABLE", "Execution audit is unavailable.", "failed"); }
    return { version: OPERATOR_VERSION, executionId, status: "completed", result };
  } catch (error) {
    try { await audit({ ...event, phase: "failed" }); }
    catch { return fail("AUDIT_UNAVAILABLE", "Execution audit is unavailable.", "failed"); }
    return error instanceof z.ZodError
      ? fail("INVALID_INPUT", "Input did not match the operation schema.")
      : fail("READ_FAILED", "Unable to complete this operation; no result returned.", "failed");
  }
}
