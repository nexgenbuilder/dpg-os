import { calcLine, round2 } from "./estimating/calc";
import type { Tables } from "../integrations/supabase/types";
import type { Responsibility } from "./estimating/types";

export type ProjectMaterial = Tables<"project_materials">;
export type OriginalBudget = Tables<"project_original_budgets">;

/** Material value at captured unit rates. Estimate factors stay in the original
 * budget; recorded expenses, not allocated/used value, determine actual cost. */
export type MaterialValueInput = Pick<
  ProjectMaterial,
  | "id"
  | "name"
  | "unit_code"
  | "responsibility"
  | "quantity_required"
  | "unit_cost"
  | "quantity_allocated"
  | "quantity_consumed"
>;

export function materialProgress(row: MaterialValueInput) {
  const value = (quantity: number) =>
    row.unit_cost === null
      ? null
      : calcLine({
          id: row.id,
          lineType: "MATERIAL",
          responsibility: row.responsibility as Responsibility,
          description: row.name,
          quantity,
          unitCode: row.unit_code,
          unitCost: Number(row.unit_cost),
          wasteFactor: 0,
          burdenFactor: 0,
          crewSize: 1,
          duration: 1,
          allowanceAmount: 0,
          markupPercent: 0,
          factors: [],
        }).totalAmount;
  return {
    remaining: Math.max(0, Number(row.quantity_required) - Number(row.quantity_allocated)),
    unused: Math.max(0, Number(row.quantity_allocated) - Number(row.quantity_consumed)),
    plannedValue: value(Number(row.quantity_required)),
    allocatedValue: value(Number(row.quantity_allocated)),
    usedValue: value(Number(row.quantity_consumed)),
  };
}

export function projectMaterialSummary(
  rows: (MaterialValueInput & { is_archived: boolean; reconciled_to_id: string | null })[],
) {
  const active = rows.filter((r) => !r.is_archived && !r.reconciled_to_id);
  const dpg = active.filter((r) => r.responsibility === "DPG");
  return {
    count: active.length,
    needsAllocation: active.filter((r) => materialProgress(r).remaining > 0).length,
    unknownRates: dpg.filter((r) => r.unit_cost === null).length,
    plannedValue: round2(dpg.reduce((s, r) => s + (materialProgress(r).plannedValue ?? 0), 0)),
    allocatedValue: round2(dpg.reduce((s, r) => s + (materialProgress(r).allocatedValue ?? 0), 0)),
    usedValue: round2(dpg.reduce((s, r) => s + (materialProgress(r).usedValue ?? 0), 0)),
  };
}

export function validateMaterialProgress(allocated: string, used: string) {
  if ([allocated, used].some((v) => !v.trim() || !Number.isFinite(Number(v)) || Number(v) < 0))
    throw new Error("Enter a non-negative number for both quantities.");
  if (Number(used) > Number(allocated))
    throw new Error("Used quantity cannot exceed the total allocated to this project.");
}
