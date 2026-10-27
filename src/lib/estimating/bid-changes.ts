/** Pure helpers for showing what changed in a bid. Nothing here calculates money. */

export const BASIS = ["VERIFIED", "ESTIMATED", "ASSUMPTION"] as const;
export type Basis = (typeof BASIS)[number];
export const BASIS_LABELS: Record<Basis | "UNKNOWN", string> = {
  VERIFIED: "Verified",
  ESTIMATED: "Estimated",
  ASSUMPTION: "Assumption",
  UNKNOWN: "Unknown",
};

/** A line without a basis is Unknown — never treated as Verified. */
export const basisOf = (value: string | null | undefined): Basis | "UNKNOWN" =>
  (BASIS as readonly string[]).includes(value ?? "") ? (value as Basis) : "UNKNOWN";

export function basisSummary(lines: { basis?: string | null }[]) {
  const out = { VERIFIED: 0, ESTIMATED: 0, ASSUMPTION: 0, UNKNOWN: 0 };
  for (const l of lines) out[basisOf(l.basis)] += 1;
  return out;
}

/** Validation used by forms and AI tools; the database enforces the same rule. */
export function basisError(basis: string | null | undefined, source: string | null | undefined) {
  if (basis === "VERIFIED" && !source?.trim()) return "A verified line needs a source (quote, price list, plan page or measurement).";
  return null;
}

type ScopeSnapshot = {
  name: string;
  quantity: number | string;
  unit_code: string;
  commercial_class: string;
  customer_description: string | null;
};
export type ScopeChangeArgs = {
  action: "add" | "set_quantity" | "set_class" | "set_description" | "remove";
  name: string;
  quantity: number;
  unit_code: string;
  commercial_class: string;
  customer_description: string;
};
export type FieldChange = { field: string; before: string; after: string };

/** Before → after rows for a proposed scope change, built from the saved scope. */
export function scopeChangePreview(current: ScopeSnapshot | null, args: ScopeChangeArgs): FieldChange[] {
  const cls = (v: string) => v?.toUpperCase() || "BASE";
  if (args.action === "add")
    return [
      { field: "Scope", before: "—", after: args.name || "(unnamed)" },
      { field: "Quantity", before: "—", after: `${args.quantity} ${args.unit_code || "LS"}` },
      { field: "Class", before: "—", after: cls(args.commercial_class) },
    ];
  if (!current) return [];
  if (args.action === "set_quantity")
    return [{ field: "Quantity", before: `${Number(current.quantity)} ${current.unit_code}`, after: `${args.quantity} ${current.unit_code}` }];
  if (args.action === "set_class")
    return [{ field: "Class", before: current.commercial_class, after: cls(args.commercial_class) }];
  if (args.action === "set_description")
    return [{ field: "Customer description", before: current.customer_description || "—", after: args.customer_description || "—" }];
  return [{ field: "Class", before: current.commercial_class, after: "EXCLUDED (nothing is deleted)" }];
}

export const changeKind = (action: string) =>
  action === "add" ? "Added" : action === "remove" ? "Removed" : "Modified";

type Line = { line_type: string; description: string; quantity: number | string; unit_code: string; unit_cost: number | string };
export type LineDiff = { kind: "added" | "removed" | "changed"; description: string; changes: FieldChange[] };

/** Line differences inside one matched scope. Lines match by type + description, by occurrence. */
export function diffLines(a: Line[], b: Line[]): LineDiff[] {
  const key = (lines: Line[]) => {
    const seen = new Map<string, number>();
    return lines.map((l) => {
      const base = `${l.line_type}|${l.description.trim().toLowerCase()}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      return { k: `${base}#${n}`, l };
    });
  };
  const left = key(a);
  const right = new Map(key(b).map((x) => [x.k, x.l]));
  const out: LineDiff[] = [];
  for (const { k, l } of left) {
    const other = right.get(k);
    right.delete(k);
    if (!other) {
      out.push({ kind: "removed", description: l.description, changes: [] });
      continue;
    }
    const changes: FieldChange[] = [];
    if (Number(l.quantity) !== Number(other.quantity) || l.unit_code !== other.unit_code)
      changes.push({ field: "Quantity", before: `${Number(l.quantity)} ${l.unit_code}`, after: `${Number(other.quantity)} ${other.unit_code}` });
    if (Number(l.unit_cost) !== Number(other.unit_cost))
      changes.push({ field: "Rate", before: String(Number(l.unit_cost)), after: String(Number(other.unit_cost)) });
    if (changes.length) out.push({ kind: "changed", description: l.description, changes });
  }
  for (const l of right.values()) out.push({ kind: "added", description: l.description, changes: [] });
  return out;
}

/** Honest result for "create customer + lead": never reports full success when the lead failed. */
export function customerCreationOutcome(contactId: string, leadRequested: boolean, leadId: string | null, leadError: string | null) {
  if (!leadRequested || leadId) return { created: true as const, contactId, leadId };
  return {
    created: "partial" as const,
    contactId,
    leadId: null,
    message: `The customer was saved, but the lead could not be created${leadError ? `: ${leadError}` : ""}. Offer to create just the lead for this customer; do not create the customer again.`,
  };
}

type RateRow = { id: string; material_id: string; vendor_id: string; unit_code: string; cost_per_unit: number | string; expiration_date: string | null; is_current: boolean };

/**
 * Cost line from an AI proposal. Price is the saved vendor rate or 0 (unpriced);
 * an expired or superseded rate can never be marked VERIFIED.
 */
export function costLineRow(
  args: { line_type: string; description: string; quantity: number; unit_code: string; basis: string; basis_source: string },
  rate: RateRow | null,
  today: string,
) {
  const description = args.description.trim().slice(0, 200);
  if (!description) return { error: "A cost line needs a description." };
  if (!(args.quantity >= 0)) return { error: "Quantity must be zero or more." };
  if (rate && args.line_type !== "MATERIAL") return { error: "Vendor rates only apply to material lines." };
  const stale = Boolean(rate && (!rate.is_current || (rate.expiration_date && rate.expiration_date < today)));
  let basis = args.basis;
  let source = args.basis_source.trim().slice(0, 500) || null;
  if (rate && !source) source = `Vendor rate ${rate.id}`;
  if (basis === "VERIFIED" && (!source || stale || (args.line_type === "MATERIAL" && !rate))) basis = "ESTIMATED";
  return {
    row: {
      line_type: args.line_type,
      description,
      quantity: args.quantity,
      unit_code: (rate?.unit_code || args.unit_code || "UNIT").slice(0, 12),
      unit_cost: rate ? Number(rate.cost_per_unit) : 0,
      material_id: rate?.material_id ?? null,
      vendor_id: rate?.vendor_id ?? null,
      rate_snapshot: rate ? { vendor_rate_id: rate.id, cost_per_unit: Number(rate.cost_per_unit), expired: stale } : {},
      basis,
      basis_source_ref: source,
    },
    stale,
  };
}
