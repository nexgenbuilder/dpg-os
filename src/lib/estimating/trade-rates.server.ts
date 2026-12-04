import type { BusinessOperationContext } from "../agent-core/context.server";
import { requireQuery } from "../agent-core/complete-rows";

/** Catalog evidence for estimators. Applying a rate to a version is a separate human decision. */
export async function findTradeRates(
  ctx: BusinessOperationContext,
  kind: "LABOR" | "SUBCONTRACT",
  search: string,
) {
  const permission = await ctx.supabase.rpc("can_write", { _module: "estimating" });
  if (permission.error || permission.data !== true)
    return {
      available: false,
      message: "Estimating permission is required to see internal rates.",
    };
  const term = search.trim();
  if (term.length < 2 || term.length > 80)
    return {
      available: false,
      message: "Enter two to eighty characters of a labor class or subcontract trade.",
    };
  const pattern = "%" + term.replace(/[\\_%*]/g, (char) => "\\" + char) + "%";
  const today = new Date().toISOString().slice(0, 10);
  // Fetch one extra row so the caller can distinguish a complete result from a limited search.
  if (kind === "LABOR") {
    const rates = requireQuery(
      await ctx.supabase
        .from("labor_rates")
        .select(
          "id, rate, unit_code, burden_factor, cost_method, effective_date, expiration_date, labor_classes!inner(name)",
        )
        .eq("labor_classes.is_active", true)
        .ilike("labor_classes.name", pattern)
        .eq("is_current", true)
        .lte("effective_date", today)
        .or(`expiration_date.is.null,expiration_date.gte.${today}`)
        .order("effective_date", { ascending: false })
        .order("id")
        .limit(21),
    );
    return {
      available: true,
      kind,
      asOf: today,
      truncated: rates.length > 20,
      rates: rates.slice(0, 20),
    };
  }
  const rates = requireQuery(
    await ctx.supabase
      .from("subcontractor_rates")
      .select("id, trade, rate, unit_code, effective_date, subcontractors!inner(name)")
      .eq("subcontractors.status", "ACTIVE")
      .ilike("trade", pattern)
      .eq("is_current", true)
      .lte("effective_date", today)
      .order("effective_date", { ascending: false })
      .order("id")
      .limit(21),
  );
  return {
    available: true,
    kind,
    asOf: today,
    truncated: rates.length > 20,
    rates: rates.slice(0, 20),
  };
}
