import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildBusinessOperations, WRITE_TOOLS } from "./operations.server";
import { operationInputSchema } from "./tool-schema";
import type { BusinessOperationContext } from "./context.server";

describe("agent discovery input contracts", () => {
  it("exports every existing read schema as a strict object", () => {
    const registry = buildBusinessOperations({} as BusinessOperationContext);
    const reads = Object.entries(registry).filter(([name]) => !(WRITE_TOOLS as readonly string[]).includes(name));
    expect(reads).toHaveLength(29);
    for (const [,operation] of reads) {
      const schema = operationInputSchema(operation.inputSchema);
      expect(schema.type).toBe("object");
      expect(schema.additionalProperties).toBe(false);
      expect(schema.required?.sort()).toEqual(Object.keys(schema.properties ?? {}).sort());
    }
  });
  it("preserves nullable enums and argument descriptions", () => {
    const schema = operationInputSchema(z.object({ visibility:z.enum(["private","public"]).nullable(), cost:z.number().describe("Cost") }).strict());
    expect(schema.properties?.["visibility"]).toEqual({anyOf:[{type:"string",enum:["private","public"]},{type:"null"}]});
    expect(schema.properties?.["cost"]).toEqual({type:"number",description:"Cost"});
  });
  it("rejects constraints and optional fields it cannot faithfully express", () => {
    expect(operationInputSchema(z.object({x:z.string().min(1).max(200)}).strict()).properties?.["x"]).toEqual({type:"string",minLength:1,maxLength:200});
    expect(() => operationInputSchema(z.object({x:z.string().email()}).strict())).toThrow();
    expect(() => operationInputSchema(z.object({x:z.string().optional()}).strict())).toThrow();
    expect(() => operationInputSchema(z.object({x:z.string()}))).toThrow();
  });
});
