import { it, expect } from "vitest";
import {
  loadSupply,
  supplyText,
  supplyRow,
  availableSteps,
  validateMovement,
} from "./field-supply";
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
it("limits requests to the signed plan and checks references", () => {
  const plan = supplyRow.parse(row);
  if (!("purchase_quantity" in plan)) throw Error("Expected matched fixture");
  expect(availableSteps(plan)).toEqual({ request: "3" });
  expect(validateMovement(plan, "request", "3", "REQ-1")).toBeNull();
  for (const input of ["0", "-1", "2.5", "4", "NaN", "1e0"])
    expect(validateMovement(plan, "request", input, "REQ-1")).toBeTruthy();
  expect(validateMovement(plan, "request", "1", " ")).toBeTruthy();
});
it("preserves open delivery and credit work when a mapping changes", () => {
  const plan = supplyRow.parse({
    ...row,
    mapping_changed: true,
    fulfillment: {
      revision: 4,
      requested: "3",
      ordered: "2",
      received: "1",
      returned: "1",
      credited: "0",
      awaiting_order: "1",
      awaiting_delivery: "1",
      net_received: "0",
      awaiting_credit: "1",
      recent: [],
    },
  });
  if (!("purchase_quantity" in plan)) throw Error("Expected tracked line");
  expect(availableSteps(plan)).toEqual({ received: "1", credited: "1" });
  expect(validateMovement(plan, "ordered", "1", "PO")).toBeTruthy();
});
