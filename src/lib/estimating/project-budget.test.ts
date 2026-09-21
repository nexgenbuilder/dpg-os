import { describe, expect, it } from "vitest";
import { calcProjectBudget, calcProjectPortfolio, type ChangeOrderImpact } from "./calc";
const project = { id: "p", contract_value: 1000, estimated_cost: 600 };
const change = (values: Partial<ChangeOrderImpact> = {}): ChangeOrderImpact => ({
  project_id: "p",
  amount: 200,
  cost_impact: 120,
  status: "APPROVED",
  ...values,
});

describe("current project budgets", () => {
  it("includes signed approved changes, ignores requests, and preserves the original", () => {
    const before = { ...project };
    const result = calcProjectBudget(project, [
      change(),
      change({ amount: -50, cost_impact: -20 }),
      change({ status: "DRAFT" }),
      change({ status: "SENT" }),
      change({ status: "VOID" }),
      change({ status: "DECLINED" }),
      change({ project_id: "other" }),
    ]);
    expect(result).toMatchObject({
      approvedContractChange: 150,
      approvedKnownCostChange: 100,
      currentContract: 1150,
      currentCostBudget: 700,
      projectedProfit: 450,
    });
    expect(project).toEqual(before);
  });
  it("keeps unknown costs explicit and withholds profit until every approved cost is recorded", () => {
    expect(calcProjectBudget(project, [change({ cost_impact: null })], 800)).toMatchObject({
      currentContract: 1200,
      knownCostBudget: 600,
      currentCostBudget: null,
      missingCostCount: 1,
      forecastCost: null,
      projectedProfit: null,
      marginPercent: null,
    });
    expect(calcProjectBudget(project, [change({ cost_impact: 0 })], 800)).toMatchObject({
      currentCostBudget: 600,
      missingCostCount: 0,
      forecastCost: 800,
      projectedProfit: 400,
    });
    expect(
      calcProjectBudget(project, [change({ cost_impact: null, status: "DRAFT" })]).projectedProfit,
    ).toBe(400);
  });
  it("rounds signed totals to cents and uses recorded overruns instead of the lower budget", () => {
    expect(
      calcProjectBudget(
        project,
        [change({ amount: 0.1, cost_impact: -0.1 }), change({ amount: 0.2, cost_impact: -0.2 })],
        800,
      ),
    ).toMatchObject({
      currentContract: 1000.3,
      currentCostBudget: 599.7,
      forecastCost: 800,
      projectedProfit: 200.3,
    });
  });
  it("evaluates each project overrun before aggregation and includes company expenses", () => {
    const result = calcProjectPortfolio(
      [project, { ...project, id: "b" }],
      [],
      [
        { project_id: "p", amount: 900 },
        { project_id: "b", amount: 100 },
        { project_id: null, amount: 50 },
      ],
    );
    expect(result).toMatchObject({ contracted: 2000, recordedCost: 1050, projectedProfit: 450 });
    expect(result.rows.map((r) => r.forecastCost)).toEqual([900, 600]);
  });
  it("keeps portfolio totals unavailable when an approved change lacks a cost", () => {
    expect(calcProjectPortfolio([project], [change({ cost_impact: null })], [])).toMatchObject({
      contracted: 1200,
      missingCostCount: 1,
      projectedProfit: null,
    });
  });
});
