import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildBusinessOperations } from "./operations.server";
import { OPERATION_METADATA } from "./metadata";
import { rehearsalOperations, REHEARSAL_READ_NAMES, REHEARSAL_DRAFT_NAMES } from "./rehearsal-operations.server";
import { createAgentCredential } from "./credentials.server";
import type { MetadataSql } from "./persistence.server";
import { defineOperation } from "./registry";
import { discoverGrantedReads, executeGrantedRead } from "./executor.server";
import type { BusinessOperationContext } from "./context.server";

describe("scoped read executor", () => {
  const grant = { employeeId: "employee", connectionId: "connection", scopes: ["crm.read"] };
  const fixture = () => {
    const run = vi.fn(async () => ({ found: true }));
    const registry = {
      sales_pipeline: defineOperation({ description: "pipeline", inputSchema: z.object({}).strict(), execute: run }),
      create_customer: defineOperation({ description: "create", inputSchema: z.object({}), needsApproval: true, execute: run }),
    };
    const audit = vi.fn(async () => {});
    return { registry, run, audit };
  };
  it("covers all operations in the metadata catalog", () => {
    const ordinary=Object.keys(buildBusinessOperations({} as BusinessOperationContext));
    const rehearsal=Object.keys(rehearsalOperations({query:vi.fn()} as unknown as MetadataSql,createAgentCredential().token));
    expect(rehearsal.sort()).toEqual([...REHEARSAL_READ_NAMES,...REHEARSAL_DRAFT_NAMES].sort());
    expect(ordinary.filter(name=>rehearsal.includes(name))).toEqual([]);
    expect(Object.keys(OPERATION_METADATA).sort()).toEqual([...ordinary,...rehearsal].sort());
  });
  it("only discovers and executes granted reads", async () => {
    const { registry, run, audit } = fixture();
    expect(discoverGrantedReads(registry, grant.scopes).map(t => t.name)).toEqual(["sales_pipeline"]);
    const result = await executeGrantedRead(registry, grant, "sales_pipeline", {}, audit);
    expect(result.status).toBe("completed");
    expect(run).toHaveBeenCalledOnce();
    expect(audit).toHaveBeenCalledTimes(2);
  });
  it("denies missing scopes, write operations and inherited names", async () => {
    const { registry, run, audit } = fixture();
    expect(await executeGrantedRead(registry, { ...grant, scopes: [] }, "sales_pipeline", {}, audit)).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(await executeGrantedRead(registry, grant, "create_customer", {}, audit)).toMatchObject({ error: { code: "APPROVAL_REQUIRED" } });
    expect(await executeGrantedRead(registry, grant, "toString", {}, audit)).toMatchObject({ error: { code: "UNKNOWN_TOOL" } });
    expect(run).not.toHaveBeenCalled();
  });
  it("fails closed when the audit sink is unavailable", async () => {
    const { registry, run } = fixture();
    const result = await executeGrantedRead(registry, grant, "sales_pipeline", {}, async () => { throw new Error("audit failure"); });
    expect(result).toMatchObject({ error: { code: "AUDIT_UNAVAILABLE" } });
    expect(run).not.toHaveBeenCalled();
  });
  it("rejects invalid input without invoking the handler", async () => {
    const { registry, run, audit } = fixture();
    expect(await executeGrantedRead(registry, grant, "sales_pipeline", { unexpected: true }, audit)).toMatchObject({ error: { code: "INVALID_INPUT" } });
    expect(run).not.toHaveBeenCalled();
  });
});
