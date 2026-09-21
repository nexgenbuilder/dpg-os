import { describe, expect, it } from "vitest";
import {
  canMatchMaterial,
  reconciliationDecisions,
  reconciliationPlan,
  type ReconciliationLine,
} from "./project-reconciliation";
import { projectMaterialSummary, type ProjectMaterial } from "./project-materials";

const material = (values: Partial<ProjectMaterial> = {}): ProjectMaterial => ({
  id: "old",
  project_id: "project",
  name: "Pavers",
  source_kind: "LEGACY",
  source_line_id: null,
  reconciled_to_id: null,
  material_id: null,
  scope_name: null,
  unit_code: "SQFT",
  responsibility: "DPG",
  quantity_required: 100,
  unit_cost: 8,
  quantity_allocated: 60,
  quantity_consumed: 20,
  source_snapshot: {},
  notes: "Original note",
  is_archived: false,
  revision: 0,
  created_by: null,
  created_at: "",
  updated_at: "",
  ...values,
});
const line = (values: Partial<ReconciliationLine> = {}): ReconciliationLine => ({
  id: "accepted",
  scope_id: "scope",
  scope_name: "Patio",
  line_type: "MATERIAL",
  responsibility: "DPG",
  description: "Accepted pavers",
  material_id: null,
  vendor_id: null,
  labor_class_id: null,
  subcontractor_id: null,
  cost_category_id: null,
  quantity: 100,
  quantity_required: 110,
  unit_code: "SQFT",
  crew_size: 1,
  duration: 1,
  unit_cost: 5,
  waste_factor: 0.1,
  burden_factor: 0,
  markup_percent: 0,
  allowance_amount: 0,
  selected_actual_cost: null,
  includes_labor: false,
  includes_materials: true,
  includes_equipment: false,
  rate_snapshot: {},
  notes: null,
  sort_order: 0,
  ...values,
});

describe("material connection review", () => {
  it("shows before/after plan values without adding waste twice or rewriting earlier rates", () => {
    const rows = [
      material(),
      material({
        id: "more",
        quantity_required: 20,
        quantity_allocated: 10,
        quantity_consumed: 2,
        unit_cost: null,
      }),
    ];
    const before = structuredClone(rows);
    const result = reconciliationPlan(
      { materials: rows, lines: [line()] },
      { old: "accepted", more: "accepted" },
    );
    expect(result.before).toMatchObject({
      plannedValue: 800,
      allocatedValue: 480,
      usedValue: 160,
      unknownRates: 1,
    });
    expect(result.after).toMatchObject({
      count: 1,
      plannedValue: 550,
      allocatedValue: 350,
      usedValue: 110,
      unknownRates: 0,
    });
    expect(result.accepted[0]).toMatchObject({
      quantity_required: 110,
      quantity_allocated: 70,
      quantity_consumed: 22,
      unit_cost: 5,
    });
    expect(rows).toEqual(before);
  });
  it("keeps separate requirements and third-party progress without adding third-party values to DPG", () => {
    const result = reconciliationPlan(
      {
        materials: [
          material(),
          material({
            id: "customer",
            responsibility: "CUSTOMER",
            unit_code: "UNIT",
            unit_cost: 100,
          }),
        ],
        lines: [line()],
      },
      { old: "KEEP", customer: "KEEP" },
    );
    expect(result.kept).toHaveLength(2);
    expect(result.after).toMatchObject({
      count: 3,
      plannedValue: 1350,
      allocatedValue: 480,
      usedValue: 160,
    });
    expect(result.kept[1]!.quantity_consumed).toBe(20);
    expect(result.accepted[0]!.quantity_allocated).toBe(0);
  });
  it("excludes archived and reconciled source rows from decisions and current totals", () => {
    const archived = material({ id: "archived", is_archived: true });
    const history = material({ id: "earlier", reconciled_to_id: "current" });
    const result = reconciliationPlan(
      { materials: [material(), archived, history], lines: [line()] },
      { old: "KEEP" },
    );
    expect(result.decisions).toHaveLength(1);
    expect(result.before.count).toBe(1);
    expect(projectMaterialSummary([archived, history]).allocatedValue).toBe(0);
  });
  it("requires an explicit choice and refuses an incompatible match", () => {
    const preview = { materials: [material()], lines: [line()] };
    expect(() => reconciliationDecisions(preview, {})).toThrow(/Choose what happens/);
    expect(() => reconciliationDecisions(preview, { old: "missing" })).toThrow(/compatible/);
    for (const changed of [
      material({ unit_code: "BOX" }),
      material({ responsibility: "CUSTOMER" }),
      material({ quantity_consumed: 61 }),
      material({ quantity_allocated: Infinity }),
      material({ material_id: "different" }),
    ])
      expect(canMatchMaterial(changed, line({ material_id: "catalog" }))).toBe(false);
    expect(canMatchMaterial(material({ unit_code: " sq ft " }), line())).toBe(true);
    expect(canMatchMaterial(material({ unit_code: "TON" }), line({ unit_code: "TONNE" }))).toBe(
      false,
    );
  });
  it("preserves over-plan progress instead of silently truncating it", () => {
    const result = reconciliationPlan(
      {
        materials: [material({ quantity_allocated: 150, quantity_consumed: 130 })],
        lines: [line()],
      },
      { old: "accepted" },
    );
    expect(result.accepted[0]).toMatchObject({
      quantity_required: 110,
      quantity_allocated: 150,
      quantity_consumed: 130,
    });
    expect(result.after).toMatchObject({ needsAllocation: 0, allocatedValue: 750, usedValue: 650 });
  });
});
