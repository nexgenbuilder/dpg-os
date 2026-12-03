import type { z } from "zod";

export const OPERATOR_VERSION = "1.0.0";
export type OperationCall = { toolCallId: string };

export type BusinessOperation<S extends z.ZodTypeAny> = {
  description: string;
  inputSchema: S;
  needsApproval?: boolean;
  execute: (input: z.output<S>, call: OperationCall) => Promise<unknown>;
};

export type RegisteredOperation<S extends z.ZodTypeAny = z.ZodTypeAny> =
  BusinessOperation<S> & { invoke: (input: unknown, call: OperationCall) => Promise<unknown> };

/** Provider-independent operation contract. Validation runs even without an AI SDK. */
export function defineOperation<S extends z.ZodTypeAny>(
  operation: BusinessOperation<S>,
): RegisteredOperation<S> {
  return {
    ...operation,
    async invoke(input, call) {
      return operation.execute(operation.inputSchema.parse(input), call);
    },
  };
}

export type OperationRegistry = Record<string, Pick<RegisteredOperation, "description" | "needsApproval" | "inputSchema" | "invoke">>;

export function describeOperations(registry: OperationRegistry) {
  return Object.entries(registry).map(([name, operation]) => ({
    name,
    version: OPERATOR_VERSION,
    description: operation.description,
    effect: operation.needsApproval ? "write" as const : "read" as const,
    requiresApproval: operation.needsApproval === true,
  }));
}

/**
 * Internal read-only entry point for development/test use, NOT external auth.
 * Future network adapters must authenticate, authorize scopes, and audit access
 * before calling this. Existing writes remain behind their approval flow.
 */
export async function invokeReadOperation(
  registry: OperationRegistry,
  name: string,
  input: unknown,
  call: OperationCall,
) {
  if (!Object.prototype.hasOwnProperty.call(registry, name)) {
    throw new Error("Unknown business operation.");
  }
  const operation = registry[name];
  if (!operation || operation.needsApproval !== undefined && operation.needsApproval !== false) {
    throw new Error("Operation requires the approved write path.");
  }
  return operation.invoke(input, call);
}
