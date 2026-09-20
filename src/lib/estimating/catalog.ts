import type { Tables } from "@/integrations/supabase/types";

/** Resolve current prices for new selections without mutating catalog rows or estimate snapshots. */
export function applyCurrentLaborRates(
  classes: Tables<"labor_classes">[],
  rates: Tables<"labor_rates">[],
  today = new Date().toISOString().slice(0, 10),
) {
  const current = rates
    .filter(
      (rate) =>
        rate.is_current &&
        rate.effective_date <= today &&
        (!rate.expiration_date || rate.expiration_date >= today),
    )
    .sort(
      (a, b) =>
        b.effective_date.localeCompare(a.effective_date) ||
        b.created_at.localeCompare(a.created_at),
    );
  return classes.map((row) => {
    const rate = current.find((item) => item.labor_class_id === row.id);
    return rate
      ? {
          ...row,
          default_rate: rate.rate,
          default_unit_code: rate.unit_code,
          cost_method: rate.cost_method,
          default_burden_factor: rate.burden_factor,
        }
      : row;
  });
}
