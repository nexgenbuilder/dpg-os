import { describe, expect, it } from "vitest";
import { calcEstimate } from "./calc";
import { runScenario } from "./scenarios";
import type { EstimateInput } from "./types";

const line = (id: string, lineType: "MATERIAL" | "LABOR", qty: number, cost: number) => ({
  id, lineType, responsibility: "DPG" as const, description: id, quantity: qty, unitCode: "SQFT", unitCost: cost,
  wasteFactor: 0, burdenFactor: 0, crewSize: 1, duration: 1, allowanceAmount: 0, markupPercent: 0, factors: [],
});
const input: EstimateInput = {
  sellingPrice: 3000,
  projectFactors: [],
  scopes: [{ id: "s", name: "Patio", quantity: 100, unitCode: "SQFT", executionMethod: "SELF_PERFORM" as never, commercialClass: "BASE", factors: [],
    lines: [line("m", "MATERIAL", 100, 10), line("l", "LABOR", 1, 1000)] }],
};

describe("what-if scenarios", () => {
  it("never changes the input it was given", () => {
    const before = JSON.stringify(input);
    runScenario(input, { ratePct: { MATERIAL: 10 } });
    expect(JSON.stringify(input)).toBe(before);
  });
  it("10% more expensive materials adds 10% of material cost through the shared engine", () => {
    const base = calcEstimate(input).byCategory.MATERIAL;
    const r = runScenario(input, { ratePct: { MATERIAL: 10 } });
    expect(r.costDelta).toBeCloseTo(base * 0.1, 2);
    expect(r.priceDelta).toBe(0);
  });
  it("re-prices at a chosen markup on the new cost", () => {
    const r = runScenario(input, { markupPercent: 50 });
    expect(r.scenario.sellingPrice).toBeCloseTo(r.scenario.projectedCost * 1.5, 2);
  });
});

it("scales labor duration rather than silently ignoring quantity changes",()=>{
  const r=runScenario(input,{quantityPct:10});
  expect(r.scenario.byCategory.LABOR).toBeCloseTo(r.base.byCategory.LABOR*1.1,2);
});
