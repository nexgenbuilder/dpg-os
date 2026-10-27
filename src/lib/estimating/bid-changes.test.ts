import { describe, expect, it } from "vitest";

import { basisError, basisOf, basisSummary, customerCreationOutcome, diffLines, scopeChangePreview } from "./bid-changes";

const scope = { name: "Patio", quantity: 400, unit_code: "SQFT", commercial_class: "BASE", customer_description: "Pavers" };
const args = { action: "set_quantity" as const, name: "", quantity: 450, unit_code: "", commercial_class: "", customer_description: "" };

describe("bid change rules", () => {
  it("shows before and after for a quantity change", () => {
    expect(scopeChangePreview(scope, args)).toEqual([{ field: "Quantity", before: "400 SQFT", after: "450 SQFT" }]);
  });
  it("removal marks excluded and never deletes", () => {
    expect(scopeChangePreview(scope, { ...args, action: "remove" })[0]?.after).toMatch(/EXCLUDED/);
  });
  it("verified needs a source", () => {
    expect(basisError("VERIFIED", " ")).not.toBeNull();
    expect(basisError("VERIFIED", "Pacific Hardscape quote 10/12")).toBeNull();
    expect(basisError("ASSUMPTION", "")).toBeNull();
  });
  it("missing basis is unknown, not verified", () => {
    expect(basisOf(null)).toBe("UNKNOWN");
    expect(basisSummary([{ basis: "VERIFIED" }, { basis: null }, { basis: "ASSUMPTION" }])).toEqual({ VERIFIED: 1, ESTIMATED: 0, ASSUMPTION: 1, UNKNOWN: 1 });
  });
  it("diffs lines between versions", () => {
    const a = [
      { line_type: "MATERIAL", description: "Pavers", quantity: 400, unit_code: "SQFT", unit_cost: 6 },
      { line_type: "LABOR", description: "Install", quantity: 1, unit_code: "DAY", unit_cost: 900 },
    ];
    const b = [
      { line_type: "MATERIAL", description: "Pavers", quantity: 450, unit_code: "SQFT", unit_cost: 6.5 },
      { line_type: "MATERIAL", description: "Edge restraint", quantity: 80, unit_code: "LF", unit_cost: 2 },
    ];
    const d = diffLines(a, b);
    expect(d.find((x) => x.kind === "changed")?.changes.map((c) => c.field)).toEqual(["Quantity", "Rate"]);
    expect(d.find((x) => x.kind === "removed")?.description).toBe("Install");
    expect(d.find((x) => x.kind === "added")?.description).toBe("Edge restraint");
  });
  it("reports partial customer creation when the lead fails", () => {
    expect(customerCreationOutcome("c1", true, null, "permission denied").created).toBe("partial");
    expect(customerCreationOutcome("c1", true, "l1", null).created).toBe(true);
    expect(customerCreationOutcome("c1", false, null, null).created).toBe(true);
  });
});

import { costLineRow } from "./bid-changes";
describe("AI cost lines", () => {
  const rate = { id: "r1", material_id: "m1", vendor_id: "v1", unit_code: "SQFT", cost_per_unit: "4.25", expiration_date: "2026-12-31", is_current: true };
  const args = { line_type: "MATERIAL", description: "Pavers", quantity: 300, unit_code: "EA", basis: "VERIFIED", basis_source: "" };
  it("uses the saved vendor rate, never a typed price", () => {
    const r = costLineRow(args, rate, "2026-10-27");
    expect("row" in r && r.row.unit_cost).toBe(4.25);
    expect("row" in r && r.row.unit_code).toBe("SQFT");
  });
  it("downgrades an expired quote from Verified to Estimated", () => {
    const r = costLineRow(args, { ...rate, expiration_date: "2026-01-01" }, "2026-10-27");
    expect("row" in r && r.row.basis).toBe("ESTIMATED");
  });
  it("leaves labor lines unpriced", () => {
    const r = costLineRow({ ...args, line_type: "LABOR", basis: "ASSUMPTION" }, null, "2026-10-27");
    expect("row" in r && r.row.unit_cost).toBe(0);
  });
});
