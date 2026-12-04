import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { defineOperation, describeOperations, invokeReadOperation } from "./registry";
import { buildBusinessOperations, WRITE_TOOLS } from "./operations.server";
import { buildBusinessTools } from "../assistant/tools.server";
import type { BusinessOperationContext } from "./context.server";

const call = { toolCallId: "test-call" };

describe("provider-independent DPG operation registry", () => {
  it("validates inputs before executing without inference", async () => {
    const execute = vi.fn(async (input: { project: string }) => ({ project: input.project }));
    const read = defineOperation({
      description: "Example",
      inputSchema: z.object({ project: z.string() }).strict(),
      execute,
    });
    await expect(invokeReadOperation({ read }, "read", { project: 42 }, call)).rejects.toThrow();
    expect(execute).not.toHaveBeenCalled();
    await expect(invokeReadOperation({ read }, "read", { project: "test" }, call)).resolves.toEqual({ project: "test" });
    expect(execute).toHaveBeenCalledOnce();
  });

  it("rejects writes and unknown or inherited operation names before invocation", async () => {
    const execute = vi.fn(async () => ({}));
    const write = defineOperation({ description: "Example", inputSchema: z.object({}), needsApproval: true, execute });
    await expect(invokeReadOperation({ write }, "write", {}, call)).rejects.toThrow("approved write path");
    await expect(invokeReadOperation({ write }, "toString", {}, call)).rejects.toThrow("Unknown");
    await expect(invokeReadOperation({ write }, "missing", {}, call)).rejects.toThrow("Unknown");
    expect(execute).not.toHaveBeenCalled();
  });

  it("preserves all 40 operations and 11 approval-gated writes in the SDK adapter", () => {
    // Registry construction must not query the database or require model credentials.
    const ctx = {roles:["owner_admin"]} as BusinessOperationContext;
    const registry = buildBusinessOperations(ctx);
    const legacy = buildBusinessTools(ctx);
    const metadata = describeOperations(registry);
    expect(metadata).toHaveLength(40);
    expect(metadata.filter(op => op.effect === "write").map(op => op.name).sort()).toEqual([...WRITE_TOOLS].sort());
    expect(WRITE_TOOLS).toHaveLength(11);
    expect(Object.keys(legacy).sort()).toEqual(Object.keys(registry).sort());
    for (const name of WRITE_TOOLS) expect(legacy[name]?.needsApproval).toBe(true);
  });
});
