import { describe, expect, it } from "vitest";
import {
  materialProgress,
  projectMaterialSummary,
  validateMaterialProgress,
  type ProjectMaterial,
} from "./project-materials";

const row = {
  id: "m",
  project_id: "p",
  name: "Pavers",
  source_kind: "ESTIMATE",
  source_line_id: "l",
  reconciled_to_id: null,
  material_id: null,
  scope_name: "Patio",
  unit_code: "SQFT",
  responsibility: "DPG",
  quantity_required: 110,
  unit_cost: 5.15,
  quantity_allocated: 100,
  quantity_consumed: 40,
  source_snapshot: {},
  notes: null,
  is_archived: false,
  revision: 0,
  created_by: null,
  created_at: "",
  updated_at: "",
} satisfies ProjectMaterial;
describe("project material value and quantities", () => {
  it("values adjusted quantities once and keeps expenses separate", () => {
    expect(materialProgress(row)).toEqual({
      remaining: 10,
      unused: 60,
      plannedValue: 566.5,
      allocatedValue: 515,
      usedValue: 206,
    });
  });
  it("retains non-DPG quantities without adding their value to DPG totals", () => {
    const external = { ...row, responsibility: "CUSTOMER" };
    expect(materialProgress(external).plannedValue).toBe(566.5);
    expect(projectMaterialSummary([external])).toMatchObject({
      needsAllocation: 1,
      plannedValue: 0,
    });
  });
  it("does not total unlike units or treat an unknown rate as a free material", () => {
    const result = projectMaterialSummary([
      row,
      { ...row, unit_code: "TON", unit_cost: null },
      { ...row, is_archived: true },
    ]);
    expect(result).toMatchObject({
      count: 2,
      needsAllocation: 2,
      unknownRates: 1,
      plannedValue: 566.5,
    });
    expect(materialProgress({ ...row, unit_cost: null }).plannedValue).toBeNull();
  });
  it("allows actual quantities above the plan without negative remaining quantities", () => {
    expect(
      materialProgress({ ...row, quantity_allocated: 120, quantity_consumed: 115 }),
    ).toMatchObject({ remaining: 0, unused: 5 });
    expect(() => validateMaterialProgress("120", "115")).not.toThrow();
  });
  it("rejects empty, negative, nonfinite, or inconsistent progress", () => {
    for (const [allocated, used] of [
      ["", "0"],
      ["-1", "0"],
      ["Infinity", "0"],
      ["1", "2"],
      ["1", "NaN"],
    ])
      expect(() => validateMaterialProgress(allocated!, used!)).toThrow();
  });
});
