import type { Tables } from "@/integrations/supabase/types";
import type { EstimateCostLineRow, EstimateVersionRow } from "./estimating/data";
import { projectMaterialSummary, type ProjectMaterial } from "./project-materials";

export type ReconciliationLine = EstimateCostLineRow & {
  scope_name: string;
  quantity_required: number;
};
export type ReconciliationPreview = {
  project: Tables<"projects">;
  estimate: Tables<"estimates">;
  version: EstimateVersionRow;
  materials: ProjectMaterial[];
  lines: ReconciliationLine[];
  review_token: string;
  approved_changes: Tables<"change_orders">[];
};
export type MaterialDecision = {
  material_id: string;
  action: "MATCH" | "KEEP";
  estimate_line_id: string | null;
};
export type ReconciliationHistory = {
  previous_materials: ProjectMaterial[];
  decisions: MaterialDecision[];
  notes: string;
};

/** Must match project_material_unit_key: spelling aliases, never numeric conversion. */
export function materialUnitKey(unit: string) {
  const key = unit.trim().toUpperCase();
  const aliases: Record<string, string> = {
    "SQ FT": "SQFT",
    "SQ. FT.": "SQFT",
    SF: "SQFT",
    EA: "UNIT",
    EACH: "UNIT",
    LF: "LNFT",
    "LIN FT": "LNFT",
    CY: "CUYD",
    "CU YD": "CUYD",
  };
  return aliases[key] ?? key;
}

export function currentReconciliationMaterials(preview: Pick<ReconciliationPreview, "materials">) {
  return preview.materials.filter((m) => !m.is_archived && !m.reconciled_to_id);
}

export function canMatchMaterial(material: ProjectMaterial, line: ReconciliationLine) {
  return (
    material.source_kind !== "ESTIMATE" &&
    materialUnitKey(material.unit_code) === materialUnitKey(line.unit_code) &&
    material.responsibility === line.responsibility &&
    (!material.material_id || !line.material_id || material.material_id === line.material_id) &&
    [material.quantity_required, material.quantity_allocated, material.quantity_consumed].every(
      (n) => Number.isFinite(Number(n)) && Number(n) >= 0,
    ) &&
    Number(material.quantity_consumed) <= Number(material.quantity_allocated)
  );
}

export function reconciliationDecisions(
  preview: Pick<ReconciliationPreview, "materials" | "lines">,
  choices: Record<string, string>,
): MaterialDecision[] {
  return currentReconciliationMaterials(preview)
    .map((m) => {
      const choice = choices[m.id];
      if (!choice) throw new Error("Choose what happens to each current material.");
      if (choice === "KEEP")
        return { material_id: m.id, action: "KEEP" as const, estimate_line_id: null };
      const line = preview.lines.find((l) => l.id === choice);
      if (!line || !canMatchMaterial(m, line))
        throw new Error(
          "Choose a compatible accepted material, or keep this requirement separately.",
        );
      return { material_id: m.id, action: "MATCH" as const, estimate_line_id: choice };
    })
    .sort((a, b) => a.material_id.localeCompare(b.material_id));
}

/** Preview the same whole-row transfers as the transaction. Money stays in the
 * shared estimating calculator. Earlier rows are excluded, never reset. */
export function reconciliationPlan(
  preview: Pick<ReconciliationPreview, "materials" | "lines">,
  choices: Record<string, string>,
) {
  const decisions = reconciliationDecisions(preview, choices);
  const current = currentReconciliationMaterials(preview);
  const kept = current.filter((m) => choices[m.id] === "KEEP");
  const accepted = preview.lines.map((line) => {
    const carriedFrom = current.filter((m) => choices[m.id] === line.id);
    return {
      ...line,
      name: line.description,
      is_archived: false,
      reconciled_to_id: null,
      quantity_allocated: carriedFrom.reduce((total, m) => total + Number(m.quantity_allocated), 0),
      quantity_consumed: carriedFrom.reduce((total, m) => total + Number(m.quantity_consumed), 0),
      carriedFrom,
    };
  });
  return {
    decisions,
    kept,
    accepted,
    before: projectMaterialSummary(current),
    after: projectMaterialSummary([...accepted, ...kept]),
  };
}
