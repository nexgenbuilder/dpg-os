import { z } from "zod";

/** JSON Schema subset for the current read-only Zod v3 contracts.
 * Fail closed for unknown constructs instead of advertising an inaccurate schema.
 * Runtime Zod validation remains authoritative. */
export type ToolJsonSchema = {
  type?: "object" | "string" | "number" | "integer" | "array" | "null";
  description?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  items?: ToolJsonSchema;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  properties?: Record<string, ToolJsonSchema>;
  required?: string[];
  additionalProperties?: false;
  anyOf?: ToolJsonSchema[];
};
function convert(schema: z.ZodTypeAny): ToolJsonSchema {
  let result: ToolJsonSchema;
  if (schema instanceof z.ZodString) {
    result = { type: "string" };
    for (const check of schema._def.checks) {
      if (check.kind === "min") result.minLength = Math.max(result.minLength ?? 0, check.value);
      else if (check.kind === "max") result.maxLength = Math.min(result.maxLength ?? Number.MAX_SAFE_INTEGER, check.value);
      else if (check.kind === "length") {
        result.minLength = Math.max(result.minLength ?? 0, check.value);
        result.maxLength = Math.min(result.maxLength ?? Number.MAX_SAFE_INTEGER, check.value);
      }
      else throw new Error("Unsupported string constraint.");
    }
  } else if (schema instanceof z.ZodNumber) {
    result = { type: "number" };
    for(const check of schema._def.checks){
      if(check.kind==="int")result.type="integer";
      else if(check.kind==="min" && check.inclusive)result.minimum=Math.max(result.minimum??-Infinity,check.value);
      else if(check.kind==="max" && check.inclusive)result.maximum=Math.min(result.maximum??Infinity,check.value);
      else throw new Error("Unsupported number constraint.");
    }
  } else if (schema instanceof z.ZodArray) {
    result = {type:"array",items:convert(schema.element)};
    if(schema._def.exactLength!==null)throw Error("Unsupported exact array length.");
    if(schema._def.minLength)result.minItems=schema._def.minLength.value;
    if(schema._def.maxLength)result.maxItems=schema._def.maxLength.value;
  } else if (schema instanceof z.ZodEnum) {
    result = { type: "string", enum: [...schema.options] };
  } else if (schema instanceof z.ZodNullable) {
    result = { anyOf: [convert(schema.unwrap()), { type: "null" }] };
  } else if (schema instanceof z.ZodObject) {
    if (schema._def.unknownKeys !== "strict" || !(schema._def.catchall instanceof z.ZodNever)) throw new Error("Only strict input objects are supported.");
    const shape: Record<string, z.ZodTypeAny> = schema.shape;
    result = { type: "object", properties: Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, convert(value)])),
      required: Object.keys(shape), additionalProperties: false };
  } else throw new Error("Unsupported tool input schema.");
  return schema.description ? { ...result, description: schema.description } : result;
}
export function operationInputSchema(schema: z.ZodTypeAny) {
  const result = convert(schema);
  if (result.type !== "object") throw new Error("Tool inputs must be strict objects.");
  return result;
}
