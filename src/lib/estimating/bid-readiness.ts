import { basisOf } from "./bid-changes";

type Scope = { id: string; commercial_class: string; customer_description: string | null };
type Line = {
  scope_id: string; line_type: string; unit_cost: number; allowance_amount: number;
  responsibility: string; basis: string | null; basis_source_ref: string | null; rate_snapshot: unknown;
};
type Question = { status: string; blocks_pricing: boolean };

function snapshotOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

/** Advisory review of saved evidence, not approval or a replacement pricing engine.
 * Excluded scopes never contribute to the readiness flags. Catalog freshness is
 * not established by a historical snapshot or a human-supplied source label. */
export function inspectBidReadiness(scopes: Scope[], lines: Line[], questions: Question[], asOf: string) {
  const included = scopes.filter(scope => scope.commercial_class !== "EXCLUDED");
  const ids = new Set(included.map(scope => scope.id));
  const active = lines.filter(line => ids.has(line.scope_id));
  const pricedScopes = new Set(active.map(line => line.scope_id));
  const costs = active.filter(line => line.responsibility === "DPG");
  const basis = { VERIFIED: 0, ESTIMATED: 0, ASSUMPTION: 0, UNKNOWN: 0 };
  let missingSources = 0, missingPrices = 0, flaggedStale = 0, catalogNotRevalidated = 0;
  for (const line of costs) {
    const label = basisOf(line.basis);
    basis[label]++;
    if (label === "VERIFIED" && !line.basis_source_ref?.trim()) missingSources++;
    const amount = Number(line.line_type === "ALLOWANCE" ? line.allowance_amount : line.unit_cost);
    if (!Number.isFinite(amount) || amount <= 0) missingPrices++;
    const snapshot = snapshotOf(line.rate_snapshot);
    const expires = snapshot["expiration_date"];
    if (snapshot["expired"] === true || snapshot["is_current"] === false ||
        (typeof expires === "string" && /^\d{4}-\d{2}-\d{2}$/.test(expires) && expires < asOf)) flaggedStale++;
    else if (snapshot["vendor_rate_id"] || snapshot["labor_rate_id"] || snapshot["subcontractor_rate_id"]) catalogNotRevalidated++;
  }
  const blockingQuestions = questions.filter(q => q.status === "OPEN" && q.blocks_pricing).length;
  return {
    asOf,
    includedScopes: included.length,
    excludedScopes: scopes.length - included.length,
    scopesWithoutLines: included.filter(s => !pricedScopes.has(s.id)).map(s => s.id),
    scopesWithoutCustomerDescription: included.filter(s => !s.customer_description?.trim()).map(s => s.id),
    blockingQuestions,
    missingPrices,
    basis,
    verifiedWithoutSource: missingSources,
    snapshotsFlaggedStale: flaggedStale,
    catalogReferencesNotRevalidated: catalogNotRevalidated,
    note: "Advisory only. Saved source labels and snapshots do not establish current catalog validity or proposal approval.",
  };
}
