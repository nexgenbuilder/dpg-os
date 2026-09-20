import type { CommercialClass, CostLineInput, ExecutionMethod, FactorInput, LineType, Responsibility, ScopeInput } from "./types";
import type { EstimateCostLineRow } from "./data";

export type ScopeRow = { id: string; name: string; quantity: number; unit_code: string; execution_method: string; commercial_class: string; is_selected?: boolean };
export type FactorAppRow = {
  id: string;
  scope_id: string | null;
  cost_line_id: string | null;
  name: string;
  factor_type: string;
  value: number;
  calculation_mode: string;
  applies_to: string;
};

function toFactorInput(row: FactorAppRow): FactorInput {
  return {
    id: row.id,
    name: row.name,
    factorType: row.factor_type as FactorInput["factorType"],
    value: Number(row.value),
    calculationMode: row.calculation_mode as FactorInput["calculationMode"],
    appliesTo: row.applies_to,
  };
}

/** Converts database rows into the pure inputs the calculation engine expects. */
export function buildEstimateInput(
  scopes: ScopeRow[],
  lines: EstimateCostLineRow[],
  factorApps: FactorAppRow[],
  sellingPrice: number,
  includedOptionalScopeIds: string[] = scopes.filter((scope) => scope.is_selected).map((scope) => scope.id),
) {
  const lineFactors = new Map<string, FactorInput[]>();
  const scopeFactors = new Map<string, FactorInput[]>();
  const projectFactors: FactorInput[] = [];

  for (const app of factorApps) {
    if (app.cost_line_id) {
      lineFactors.set(app.cost_line_id, [...(lineFactors.get(app.cost_line_id) ?? []), toFactorInput(app)]);
    } else if (app.scope_id) {
      scopeFactors.set(app.scope_id, [...(scopeFactors.get(app.scope_id) ?? []), toFactorInput(app)]);
    } else {
      projectFactors.push(toFactorInput(app));
    }
  }

  const scopeInputs: ScopeInput[] = scopes.map((scope) => ({
    id: scope.id,
    name: scope.name,
    quantity: Number(scope.quantity),
    unitCode: scope.unit_code,
    executionMethod: scope.execution_method as ExecutionMethod,
    commercialClass: scope.commercial_class as CommercialClass,
    factors: scopeFactors.get(scope.id) ?? [],
    lines: lines
      .filter((line) => line.scope_id === scope.id)
      .map<CostLineInput>((line) => ({
        id: line.id,
        lineType: line.line_type as LineType,
        responsibility: line.responsibility as Responsibility,
        description: line.description,
        quantity: Number(line.quantity),
        unitCode: line.unit_code,
        unitCost: Number(line.unit_cost),
        wasteFactor: Number(line.waste_factor),
        burdenFactor: Number(line.burden_factor),
        crewSize: Number(line.crew_size),
        duration: Number(line.duration),
        allowanceAmount: Number(line.allowance_amount),
        markupPercent: Number(line.markup_percent),
        selectedActualCost: line.selected_actual_cost,
        factors: lineFactors.get(line.id) ?? [],
      })),
  }));

  return { scopes: scopeInputs, projectFactors, sellingPrice, includedOptionalScopeIds };
}

