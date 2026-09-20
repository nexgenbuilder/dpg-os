import { describe, expect, it } from "vitest";
import { calcEstimate, calcLine, compareTargets } from "./calc";
import { buildEstimateInput } from "./input";
import { losAltosEstimate } from "./los-altos.fixture";

describe("Los Altos Sprint 15 acceptance calculations", () => {
  it("reconciles the $200k bid including scope factors and all cost categories", () => {
    const result = calcEstimate(losAltosEstimate());
    expect(result.directCost).toBe(131466.24);
    expect(result.scopeFactorAmount).toBe(1117.44);
    expect(result.projectedCost).toBe(149082.72);
    expect(result.projectedProfit).toBe(50917.28);
    expect(result.marginPercent).toBe(25.46);
    expect(result.markupPercent).toBe(34.15);
    const targets = compareTargets(result, { materials: 33.33, labor: 33.33, profit: 33.33 });
    expect(targets.rows.reduce((sum, row) => sum + row.amount, 0) + targets.otherAmount).toBeCloseTo(200000, 2);
  });

  it("prices both selected options and alternates and removes neither record", () => {
    const input = losAltosEstimate();
    const baseline = calcEstimate(input);
    input.includedOptionalScopeIds = ["pergola", "lighting", "furniture"];
    const selected = calcEstimate(input);
    expect(selected.directCost - baseline.directCost).toBe(14000);
    expect(selected.scopes).toHaveLength(7);
  });

  it("retains operational requirements while switching a scope to subcontract", () => {
    const input = losAltosEstimate();
    const driveway = input.scopes[0]!;
    driveway.executionMethod = "SUBCONTRACT";
    driveway.lines.forEach((line) => { line.responsibility = "SUBCONTRACTOR"; });
    driveway.lines.push({ ...driveway.lines[0]!, id: "driveway-quote", lineType: "SUBCONTRACT", responsibility: "DPG", quantity: 1, unitCost: 24000, wasteFactor: 0 });
    const result = calcEstimate(input).scopes[0]!;
    expect(result.dpgCost).toBe(25200);
    expect(result.lines[0]!.adjustedQuantity).toBe(2592);
    expect(result.dpgByCategory.MATERIAL).toBe(0);
  });

  it("reprices changed quantity, waste and labor without mutating the prior version", () => {
    const original = losAltosEstimate();
    const snapshot = JSON.stringify(original);
    const revision = structuredClone(original);
    revision.scopes[0]!.lines[0]!.quantity = 2600;
    revision.scopes[0]!.lines[0]!.wasteFactor = 0.1;
    revision.scopes[0]!.lines[1]!.duration = 6;
    expect(calcEstimate(revision).projectedCost).toBeGreaterThan(calcEstimate(original).projectedCost);
    expect(JSON.stringify(original)).toBe(snapshot);
  });

  it("reloads selected scopes from stored rows, independently for each version", () => {
    const row = { id: "option", name: "Option", quantity: 1, unit_code: "LS", execution_method: "SELF_PERFORM", commercial_class: "OPTIONAL", is_selected: true };
    expect(buildEstimateInput([row], [], [], 200000).includedOptionalScopeIds).toEqual(["option"]);
    expect(buildEstimateInput([{ ...row, is_selected: false }], [], [], 200000).includedOptionalScopeIds).toEqual([]);
  });

  it("does not invent a subcontract charge for zero quantity", () => {
    const quote = losAltosEstimate().scopes[2]!.lines[0]!;
    expect(calcLine({ ...quote, quantity: 0 }).dpgCost).toBe(0);
  });
});
