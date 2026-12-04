import { expect, it } from "vitest";
import { inspectBidReadiness } from "./bid-readiness";

it("distinguishes included scopes, cost evidence, stale snapshots and open blockers", () => {
  const scope = (id: string, commercial_class = "BASE") => ({ id, commercial_class, customer_description: null });
  const line = (scope_id: string, more: object = {}) => ({
    scope_id, line_type: "LABOR", unit_cost: 35, allowance_amount: 0, responsibility: "DPG",
    basis: "VERIFIED", basis_source_ref: "Quote A", rate_snapshot: {}, ...more,
  });
  const result = inspectBidReadiness(
    [scope("base"), scope("empty"), scope("excluded", "EXCLUDED")],
    [line("base", { basis: "ASSUMPTION", unit_cost: 0 }),
     line("base", { basis_source_ref: null, rate_snapshot: { expired: true } }),
     line("base", { basis: "ESTIMATED", rate_snapshot: { vendor_rate_id: "catalog" } }),
     line("base", { line_type: "ALLOWANCE", unit_cost: 0, allowance_amount: 100 }),
     line("base", { responsibility: "CUSTOMER", unit_cost: 0 }),
     line("excluded", { basis: "ASSUMPTION", unit_cost: 0 })],
    [{status:"OPEN", blocks_pricing:true}, {status:"ANSWERED", blocks_pricing:true}],
    "2026-12-03",
  );
  expect(result).toMatchObject({
    includedScopes: 2, excludedScopes: 1, scopesWithoutLines: ["empty"],
    blockingQuestions: 1, missingPrices: 1, verifiedWithoutSource: 1,
    basis: { VERIFIED: 2, ESTIMATED: 1, ASSUMPTION: 1, UNKNOWN: 0 },
    snapshotsFlaggedStale: 1, catalogReferencesNotRevalidated: 1,
  });
});
