import { it, expect } from "vitest";
import { loadSupply, supplyText, supplyRow } from "./field-supply";
const row = {
  item_id: "stone",
  list_id: "list",
  status: "packaged",
  required: "21",
  unit: "EA",
  sku: "A",
  vendor: "Yard",
  material: "Stone",
  purchase_unit: "BOX",
  purchase_quantity: "3",
  units_per_pack: "10",
  surplus: "9",
  source_review: "approved",
};
it("uses the reviewed package result and never shows a recommendation on conflict", () => {
  expect(supplyText(supplyRow.parse(row))).toBe("3 BOX × 10 EA · 9 EA extra");
  expect(supplyText(supplyRow.parse({ ...row, status: "supplier_conflict" }))).toMatch(
    /Multiple vendors/,
  );
  expect(supplyRow.safeParse({ ...row, source_review: "" }).success).toBe(false);
});
it("requires all signed lines once across pages", async () => {
  const ids = Array.from({ length: 31 }, (_, i) => String(i));
  const result = await loadSupply("list", ids, async (offset) =>
    ids.slice(offset, offset + 30).map((item_id) => ({ ...row, item_id })),
  );
  expect(result.size).toBe(31);
  for (const bad of [
    [],
    [row, row],
    [{ ...row, list_id: "other" }],
    [{ ...row, item_id: "other" }],
  ]) {
    await expect(loadSupply("list", ["stone"], async () => bad)).rejects.toThrow();
  }
});
