/** What-if scenarios: adjust a copy of the estimate input and run the shared engine. Never saved. */
import { calcEstimate, priceFromMarkup, round2, type EstimateResult } from "./calc";
import type { EstimateInput, LineType } from "./types";

export type Scenario = {
  /** Percent change to unit cost by line type, e.g. { MATERIAL: 10 } = materials 10% more expensive. */
  ratePct?: Partial<Record<LineType, number>>;
  /** Percent change to every line quantity (e.g. 10 = 10% more area). */
  quantityPct?: number;
  /** Optional/alternate scope ids priced in; replaces the saved selection when given. */
  includeScopeIds?: string[];
  /** Price the scenario at this markup on projected cost; otherwise keep the selling price. */
  markupPercent?: number | undefined;
};

export function applyScenario(input: EstimateInput, s: Scenario): EstimateInput {
  const q = 1 + (s.quantityPct ?? 0) / 100;
  return {
    ...input,
    includedOptionalScopeIds: s.includeScopeIds ?? input.includedOptionalScopeIds ?? [],
    scopes: input.scopes.map((scope) => ({
      ...scope,
      lines: scope.lines.map((line) => ({
        ...line,
        quantity: line.quantity * q,
        duration: line.lineType === "LABOR" ? line.duration * q : line.duration,
        unitCost: line.unitCost * (1 + (s.ratePct?.[line.lineType] ?? 0) / 100),
      })),
    })),
  };
}

export type ScenarioOutcome = { base: EstimateResult; scenario: EstimateResult; costDelta: number; priceDelta: number; profitDelta: number };

export function runScenario(input: EstimateInput, s: Scenario): ScenarioOutcome {
  const base = calcEstimate(input);
  const adjusted = applyScenario(input, s);
  let scenario = calcEstimate(adjusted);
  if (s.markupPercent !== undefined && Number.isFinite(s.markupPercent))
    scenario = calcEstimate({ ...adjusted, sellingPrice: priceFromMarkup(scenario.projectedCost, s.markupPercent) });
  return {
    base,
    scenario,
    costDelta: round2(scenario.projectedCost - base.projectedCost),
    priceDelta: round2(scenario.sellingPrice - base.sellingPrice),
    profitDelta: round2(scenario.projectedProfit - base.projectedProfit),
  };
}
