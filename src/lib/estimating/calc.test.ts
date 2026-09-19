import { describe, expect, it } from "vitest";

import { applyFactors, calcEstimate, calcLine, calcScope, compareTargets, priceFromMargin, priceFromMarkup } from "./calc";
import type { CostLineInput, FactorInput, ScopeInput } from "./types";

const noFactors: FactorInput[] = [];

function line(overrides: Partial<CostLineInput>): CostLineInput {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    lineType: "MATERIAL",
    responsibility: "DPG",
    description: "test",
    quantity: 0,
    unitCode: "SQFT",
    unitCost: 0,
    wasteFactor: 0,
    burdenFactor: 0,
    crewSize: 1,
    duration: 1,
    allowanceAmount: 0,
    markupPercent: 0,
    factors: noFactors,
    ...overrides,
  };
}

function scope(overrides: Partial<ScopeInput>): ScopeInput {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    name: "Scope",
    quantity: 0,
    unitCode: "SQFT",
    executionMethod: "SELF_PERFORM",
    commercialClass: "BASE",
    lines: [],
    factors: noFactors,
    ...overrides,
  };
}

describe("material lines", () => {
  it("applies waste then unit cost (spec example)", () => {
    const result = calcLine(line({ lineType: "MATERIAL", quantity: 2400, wasteFactor: 0.08, unitCost: 5.15 }));
    expect(result.adjustedQuantity).toBe(2592);
    expect(result.totalAmount).toBe(13348.8);
  });
});

describe("labor lines", () => {
  it("multiplies crew × duration × rate (spec example)", () => {
    const result = calcLine(line({ lineType: "LABOR", crewSize: 4, duration: 5, unitCost: 300, unitCode: "DAY" }));
    expect(result.totalAmount).toBe(6000);
  });

  it("applies a 10% labor factor to 6000 => 6600 (spec example)", () => {
    const result = calcLine(
      line({
        lineType: "LABOR",
        crewSize: 4,
        duration: 5,
        unitCost: 300,
        factors: [{ id: "f", name: "Labor Contingency", factorType: "PERCENTAGE", value: 10, calculationMode: "ADDITIVE", appliesTo: "LABOR" }],
      }),
    );
    expect(result.totalAmount).toBe(6600);
  });

  it("applies burden separately from factors", () => {
    const result = calcLine(line({ lineType: "LABOR", crewSize: 2, duration: 10, unitCost: 100, burdenFactor: 0.2 }));
    expect(result.totalAmount).toBe(2400);
  });
});

describe("factor modes", () => {
  it("additive: 8% + 5% on 1000 = 1130", () => {
    const { amount } = applyFactors(1000, [
      { id: "a", name: "Waste", factorType: "PERCENTAGE", value: 8, calculationMode: "ADDITIVE", appliesTo: "MATERIAL" },
      { id: "b", name: "Contingency", factorType: "PERCENTAGE", value: 5, calculationMode: "ADDITIVE", appliesTo: "MATERIAL" },
    ]);
    expect(amount).toBe(1130);
  });

  it("compound: 1000 × 1.08 × 1.05 = 1134", () => {
    const { amount } = applyFactors(1000, [
      { id: "a", name: "Waste", factorType: "PERCENTAGE", value: 8, calculationMode: "COMPOUND", appliesTo: "MATERIAL" },
      { id: "b", name: "Contingency", factorType: "PERCENTAGE", value: 5, calculationMode: "COMPOUND", appliesTo: "MATERIAL" },
    ]);
    expect(amount).toBeCloseTo(1134, 6);
  });

  it("flat and unit-based factors add correctly", () => {
    const { amount } = applyFactors(
      1000,
      [
        { id: "a", name: "Permit", factorType: "FLAT", value: 450, calculationMode: "ADDITIVE", appliesTo: "PROJECT" },
        { id: "b", name: "Delivery", factorType: "UNIT_BASED", value: 0.25, calculationMode: "ADDITIVE", appliesTo: "MATERIAL" },
      ],
      800,
    );
    expect(amount).toBe(1650);
  });

  it("exposes every calculation step", () => {
    const { steps } = applyFactors(1000, [
      { id: "a", name: "Waste", factorType: "PERCENTAGE", value: 8, calculationMode: "ADDITIVE", appliesTo: "MATERIAL" },
      { id: "b", name: "Hillside", factorType: "PERCENTAGE", value: 10, calculationMode: "COMPOUND", appliesTo: "SCOPE" },
    ]);
    expect(steps).toHaveLength(2);
    expect(steps[1]!.runningTotal).toBeCloseTo(1188, 6);
  });
});

describe("allowances", () => {
  it("enters cost without inventing quantities", () => {
    const result = calcLine(line({ lineType: "ALLOWANCE", allowanceAmount: 12000 }));
    expect(result.totalAmount).toBe(12000);
    expect(result.adjustedQuantity).toBe(0);
  });
});

describe("responsibility vs operational quantity", () => {
  it("keeps subcontractor-supplied tile quantity but excludes its cost from DPG", () => {
    const tile = line({
      lineType: "MATERIAL",
      responsibility: "SUBCONTRACTOR",
      quantity: 800,
      unitCost: 9,
      wasteFactor: 0,
    });
    const result = calcLine(tile);
    expect(result.adjustedQuantity).toBe(800);
    expect(result.totalAmount).toBe(7200);
    expect(result.dpgCost).toBe(0);
  });

  it("hybrid scope mixes responsibilities without double counting", () => {
    const hybrid = scope({
      executionMethod: "HYBRID",
      lines: [
        line({ lineType: "MATERIAL", responsibility: "DPG", quantity: 1000, unitCost: 6 }),
        line({ lineType: "LABOR", responsibility: "SUBCONTRACTOR", crewSize: 3, duration: 4, unitCost: 400 }),
        line({ lineType: "SUBCONTRACT", responsibility: "DPG", quantity: 1, unitCost: 18000, includesLabor: true } as Partial<CostLineInput>),
      ],
    });
    const result = calcScope(hybrid);
    expect(result.dpgCost).toBe(24000);
    expect(result.allByCategory.LABOR).toBe(4800);
    expect(result.dpgByCategory.LABOR).toBe(0);
    expect(result.nonDpgCost).toBe(4800);
  });

  it("customer-supplied components never enter DPG cost", () => {
    const result = calcScope(
      scope({ lines: [line({ responsibility: "CUSTOMER", quantity: 10, unitCost: 500 })] }),
    );
    expect(result.dpgCost).toBe(0);
    expect(result.allByCategory.MATERIAL).toBe(5000);
  });
});

describe("options and alternates", () => {
  const base = scope({ id: "s1", commercialClass: "BASE", lines: [line({ quantity: 100, unitCost: 100 })] });
  const option = scope({ id: "s2", commercialClass: "OPTIONAL", lines: [line({ quantity: 100, unitCost: 50 })] });
  const alternate = scope({ id: "s3", commercialClass: "ALTERNATE", lines: [line({ quantity: 100, unitCost: 25 })] });
  const excluded = scope({ id: "s4", commercialClass: "EXCLUDED", lines: [line({ quantity: 100, unitCost: 999 })] });

  it("prices only base scopes by default", () => {
    const r = calcEstimate({ scopes: [base, option, alternate, excluded], projectFactors: [], sellingPrice: 0 });
    expect(r.directCost).toBe(10000);
    expect(r.optionalScopeCost).toBe(5000);
    expect(r.alternateScopeCost).toBe(2500);
    expect(r.excludedScopeCost).toBe(99900);
  });

  it("includes a toggled option without deleting anything", () => {
    const r = calcEstimate({
      scopes: [base, option, alternate, excluded],
      projectFactors: [],
      sellingPrice: 0,
      includedOptionalScopeIds: ["s2"],
    });
    expect(r.directCost).toBe(15000);
  });

  it("never prices an excluded scope even if selected", () => {
    const r = calcEstimate({
      scopes: [base, excluded],
      projectFactors: [],
      sellingPrice: 0,
      includedOptionalScopeIds: ["s4"],
    });
    expect(r.directCost).toBe(10000);
  });
});

describe("price, profit, margin and markup", () => {
  it("distinguishes margin from markup", () => {
    const r = calcEstimate({
      scopes: [scope({ lines: [line({ quantity: 1, unitCost: 100000 })] })],
      projectFactors: [],
      sellingPrice: 150000,
    });
    expect(r.projectedCost).toBe(100000);
    expect(r.projectedProfit).toBe(50000);
    expect(r.marginPercent).toBeCloseTo(33.33, 1);
    expect(r.markupPercent).toBe(50);
  });

  it("derives price from markup and from margin", () => {
    expect(priceFromMarkup(100000, 50)).toBe(150000);
    expect(priceFromMargin(100000, 33.33)).toBeCloseTo(149992.5, 0);
  });
});

describe("target economics", () => {
  it("reports variance in percentage points and keeps other costs separate", () => {
    const r = calcEstimate({
      scopes: [
        scope({
          lines: [
            line({ lineType: "MATERIAL", quantity: 1, unitCost: 37800 }),
            line({ lineType: "LABOR", crewSize: 1, duration: 1, unitCost: 29200 }),
            line({ lineType: "EQUIPMENT", quantity: 1, unitCost: 5400 }),
          ],
        }),
      ],
      projectFactors: [],
      sellingPrice: 100000,
    });
    const { rows, otherAmount } = compareTargets(r, { materials: 33.33, labor: 33.33, profit: 33.33 });
    expect(rows[0]!.current).toBe(37.8);
    expect(rows[0]!.variance).toBeCloseTo(4.47, 2);
    expect(rows[1]!.current).toBe(29.2);
    expect(otherAmount).toBe(5400);
  });
});

describe("project factors", () => {
  it("apply after scope rollup and are traceable", () => {
    const r = calcEstimate({
      scopes: [scope({ lines: [line({ quantity: 1, unitCost: 100000 })] })],
      projectFactors: [
        { id: "a", name: "Overhead", factorType: "PERCENTAGE", value: 8, calculationMode: "ADDITIVE", appliesTo: "PROJECT" },
        { id: "b", name: "Complexity", factorType: "PERCENTAGE", value: 5, calculationMode: "COMPOUND", appliesTo: "PROJECT" },
      ],
      sellingPrice: 0,
    });
    expect(r.projectedCost).toBe(113400);
    expect(r.projectFactorAmount).toBe(13400);
    expect(r.projectSteps).toHaveLength(2);
  });
});
