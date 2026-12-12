import { z } from "zod";

export const materialInstructions =
  "Prepare a JSON array of material lines for human review. Each object requires name (text), quantity (positive number) and unit (text). Optional text fields are spec, vendor_name and notes. Use only supplied facts. Flag missing quantities or units separately, never guess. No IDs, prices, approvals or orders. Maximum 50 rows.";
const line = z
  .object({
    name: z.string().trim().min(1).max(150),
    quantity: z.number().finite().positive().max(Number.MAX_SAFE_INTEGER),
    unit: z.string().trim().min(1).max(30),
    spec: z.string().trim().max(300).optional(),
    vendor_name: z.string().trim().max(150).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();
export type Line = z.infer<typeof line>;
export function parseLines(raw: string) {
  if (raw.length > 100000) throw Error("Split this draft into smaller batches.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw Error("Paste just the JSON array including the square brackets.");
  }
  const result = z.array(line).min(1).max(50).safeParse(json);
  if (!result.success) {
    const issue = result.error.issues[0]!;
    if (typeof issue.path[0] !== "number") throw Error("Provide an array of 1 to 50 materials.");
    throw Error(`Line ${issue.path[0] + 1} · ${issue.path[1] ?? "fields"} · ${issue.message}`);
  }
  return result.data;
}
export function checkBatch(lines: Line[], existing: Line[]) {
  const key = (l: Line) =>
    JSON.stringify(
      [l.name, l.unit, l.spec, l.vendor_name, l.notes].map((v) => v?.trim().toLowerCase() || ""),
    );
  const seen = new Set(existing.map(key));
  for (const line of lines) {
    if (seen.has(key(line)))
      throw Error(
        `Check repeated item “${line.name}”. Combine quantities or distinguish the work areas in notes.`,
      );
    seen.add(key(line));
  }
}
