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
