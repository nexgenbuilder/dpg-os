import { z } from "zod";
const issue = {
  supplier_missing: "Add a supplier to the next revision.",
  supplier_unknown: "Confirm this supplier’s identity against a vendor record.",
  supplier_conflict: "Multiple vendors match this supplier. Resolve the duplicate first.",
  sku_missing: "No structured SKU. Confirm the product before ordering.",
  sku_unknown: "Review the supplier SKU against the material catalog.",
  pack_conflict: "Multiple mappings match. Verify the purchase unit and pack size.",
  unit_conflict: "The job unit differs from the catalog unit. Verify the conversion.",
  quantity_invalid: "Review the job quantity.",
  pack_review: "Confirm how this purchase unit should be rounded.",
};
const quantity = z.string().regex(/^\d+(\.\d+)?$/);
export const eventLabels = {
  request: "Draft request",
  ordered: "Record existing order",
  received: "Record delivery",
  returned: "Record return",
  credited: "Record supplier credit",
};
export type EventKind = keyof typeof eventLabels;
const progress = z.object({
  revision: z.number().int().positive(),
  requested: quantity,
  ordered: quantity,
  received: quantity,
  returned: quantity,
  credited: quantity,
  awaiting_order: quantity,
  awaiting_delivery: quantity,
  net_received: quantity,
  awaiting_credit: quantity,
  recent: z.array(
    z.object({
      kind: z.enum(["request", "ordered", "received", "returned", "credited"]),
      quantity,
      reference: z.string(),
      recorded_at: z.string(),
      revision: z.number(),
    }),
  ),
});
const base = z.object({
  item_id: z.string().min(1),
  list_id: z.string().min(1),
  required: z.string(),
  unit: z.string(),
  sku: z.string().optional(),
  vendor: z.string().optional(),
});
export const supplyRow = z.union([
  base.extend({
    status: z.enum(["direct", "packaged"]),
    fulfillment: progress.optional(),
    mapping_changed: z.boolean().optional(),
    material: z.string(),
    vendor: z.string(),
    sku: z.string(),
    purchase_unit: z.string(),
    purchase_quantity: quantity,
    units_per_pack: quantity,
    surplus: quantity,
    source_review: z.string().min(1),
  }),
  base.extend({
    status: z.enum(Object.keys(issue) as [keyof typeof issue, ...(keyof typeof issue)[]]),
  }),
]);
export type SupplyRow = z.infer<typeof supplyRow>;
export function supplyText(row: SupplyRow) {
  if (!("purchase_quantity" in row)) return issue[row.status];
  const quantity = row.purchase_quantity + " " + row.purchase_unit;
  if (row.status === "direct") return quantity + " required";
  return (
    quantity +
    " × " +
    row.units_per_pack +
    " " +
    row.unit +
    " · " +
    (row.surplus === "0" ? "Exact coverage" : row.surplus + " " + row.unit + " extra")
  );
}
export async function loadSupply(
  list: string,
  ids: string[],
  page: (offset: number) => Promise<unknown>,
) {
  const result = new Map<string, SupplyRow>();
  const expected = new Set(ids);
  for (let offset = 0; offset < ids.length; offset += 30) {
    const rows = supplyRow
      .array()
      .max(30)
      .parse(await page(offset));
    for (const row of rows) {
      if (row.list_id !== list || !expected.has(row.item_id) || result.has(row.item_id))
        throw Error("The signed list changed.");
      result.set(row.item_id, row);
    }
    if (rows.length < 30) break;
  }
  if (result.size !== ids.length) throw Error("Incomplete purchasing summary.");
  return result;
}

export type MatchedSupply = Extract<SupplyRow, { purchase_quantity: string }>;
export function availableSteps(row: MatchedSupply): Partial<Record<EventKind, string>> {
  const f = row.fulfillment;
  if (!f) return row.mapping_changed ? {} : { request: row.purchase_quantity };
  const candidates = {
    received: f.awaiting_delivery,
    ordered: row.mapping_changed ? "0" : f.awaiting_order,
    credited: f.awaiting_credit,
    returned: f.net_received,
  };
  return Object.fromEntries(Object.entries(candidates).filter(([, q]) => Number(q) > 0));
}
export function validateMovement(row: MatchedSupply, kind: EventKind, q: string, ref: string) {
  const cap = availableSteps(row)[kind];
  if (!cap || !/^\d{1,12}(\.\d{1,6})?$/.test(q) || Number(q) <= 0)
    return "Enter a positive quantity.";
  if (row.status === "packaged" && /\.[0-9]*[1-9]/.test(q)) return "Use whole packages.";
  if (Number(q) > Number(cap)) return "Maximum " + cap + " " + row.purchase_unit + ".";
  if (!ref.trim() || ref.trim().length > 100) return "Add a reference of up to 100 characters.";
  return null;
}
