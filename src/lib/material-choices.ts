import { z } from "zod";
export const choiceInstructions =
  "Provide a JSON array of 2–10 alternatives for one material in its existing unit. Each needs label (finish and size), supplier and sku, all text. Only include client_cents (integer US cents per unit) with source (client price reference). Never use internal costs, invent prices or choose on behalf of the client.";
const field = z.string().trim().min(1).max(120);
const option = z
  .object({
    label: field,
    supplier: field,
    sku: field,
    client_cents: z.number().int().min(0).max(999999999).optional(),
    source: field.optional(),
  })
  .strict()
  .refine(
    (o) => (o.client_cents === undefined) === (o.source === undefined),
    "Provide both the client price and its source, or leave both blank.",
  );
export const choices = z
  .array(option)
  .min(2)
  .max(10)
  .refine(
    (rows) =>
      new Set(rows.map((o) => JSON.stringify([o.supplier.toLowerCase(), o.sku.toLowerCase()])))
        .size === rows.length,
    "Duplicate supplier and SKU. Keep one option per product.",
  );
export type Choice = z.infer<typeof option>;
export function parseChoices(input: unknown) {
  const result = choices.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0]!;
    throw Error(
      (typeof issue.path[0] === "number"
        ? "Option " + (issue.path[0] + 1) + " · " + (issue.path[1] ?? "details") + " · "
        : "") + issue.message,
    );
  }
  return result.data;
}
export function priceCents(value: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value))
    throw Error("Enter a USD price with up to two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
// Round once at the extended line total. Never substitute zero for a missing quote.
export function extendedPrice(qty: number, cents?: number) {
  if (cents === undefined || !Number.isFinite(qty) || qty <= 0) return null;
  const [units, fraction = ""] = String(qty).split(".");
  if (!units || units.includes("e") || fraction.includes("e")) return null;
  const divisor = 10n ** BigInt(fraction.length);
  const total = (BigInt(units + fraction) * BigInt(cents) + divisor / 2n) / divisor;
  return total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null;
}
export function supplierSummary(
  lines: {
    name: string;
    spec: string | null;
    vendor_name: string | null;
    quantity: number;
    unit: string;
  }[],
) {
  const groups = new Map<string, string[]>();
  for (const item of lines) {
    const supplier = item.vendor_name?.trim() || "Supplier pending";
    const rows = groups.get(supplier) ?? [];
    rows.push([item.quantity + " " + item.unit, item.name, item.spec].filter(Boolean).join(" · "));
    groups.set(supplier, rows);
  }
  return Array.from(groups, ([supplier, rows]) => ({ supplier, rows }));
}
