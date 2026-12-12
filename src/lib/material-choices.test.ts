import { it, expect } from "vitest";
import { priceCents, extendedPrice, parseChoices, supplierSummary } from "./material-choices";
const a = { label: "Ivory", supplier: "A", sku: "TR-01" },
  b = { ...a, sku: "TR-02" };
it("allows two through ten options and rejects duplicate products and approval fields", () => {
  expect(parseChoices(Array.from({ length: 10 }, (_, i) => ({ ...a, sku: "T" + i })))).toHaveLength(
    10,
  );
  for (const rows of [
    [a],
    Array(11).fill(a),
    [a, { ...a, sku: " tr-01 " }],
    [a, { ...b, selected: true }],
    [a, { ...b, source: "ref" }],
    [a, { ...b, client_cents: 100 }],
    [a, { ...b, sku: " " }],
  ]) {
    expect(() => parseChoices(rows)).toThrow();
  }
  expect(parseChoices([a, { ...b, source: "Quote", client_cents: 300 }])).toHaveLength(2);
});
it("rounds line totals once and distinguishes zero from unpriced", () => {
  expect(extendedPrice(12.5, priceCents("3.01"))).toBe(3763);
  expect(extendedPrice(1.005, 100)).toBe(101);
  expect(extendedPrice(600, 0)).toBe(0);
  expect(extendedPrice(600)).toBeNull();
  expect(() => priceCents("3.111")).toThrow();
});
it("groups quantities once and keeps missing suppliers visible", () => {
  const line = {
    name: "Stone",
    quantity: 600,
    unit: "sf",
    spec: "Ivory · SKU TR-01",
    vendor_name: "A",
  };
  const missing = { ...line, name: "Drain", vendor_name: null };
  const alias = { ...line, name: "Brick", vendor_name: "A North" };
  const summary = supplierSummary([line, missing, alias], (item) =>
    item.vendor_name === "A North" ? "A" : undefined,
  );
  expect(summary).toEqual([
    { supplier: "A", rows: [line, alias] },
    { supplier: "Supplier pending", rows: [missing] },
  ]);
});
