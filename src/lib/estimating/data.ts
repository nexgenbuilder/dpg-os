import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { CommercialClass, CostLineInput, ExecutionMethod, FactorInput, LineType, Responsibility, ScopeInput, TargetEconomics } from "./types";

export function useEstimatingCatalog() {
  return useQuery({
    queryKey: ["estimating-catalog"],
    staleTime: 60_000,
    queryFn: async () => {
      const [units, classes, materials, vendors, rates, labor, subs, factors, categories, settings] = await Promise.all([
        supabase.from("measurement_units").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("material_classes").select("*").order("sort_order"),
        supabase.from("materials").select("*").eq("is_active", true).order("name"),
        supabase.from("vendors").select("*").eq("is_active", true).order("name"),
        supabase.from("vendor_material_rates").select("*").eq("is_current", true),
        supabase.from("labor_classes").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("subcontractors").select("*").order("name"),
        supabase.from("factors").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("cost_categories").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("company_settings").select("setting_key, setting_value"),
      ]);
      const settingMap = Object.fromEntries((settings.data ?? []).map((s) => [s.setting_key, s.setting_value]));
      return {
        units: units.data ?? [],
        materialClasses: classes.data ?? [],
        materials: materials.data ?? [],
        vendors: vendors.data ?? [],
        vendorRates: rates.data ?? [],
        laborClasses: labor.data ?? [],
        subcontractors: subs.data ?? [],
        factors: factors.data ?? [],
        costCategories: categories.data ?? [],
        targets: (settingMap["target_economics"] as unknown as TargetEconomics) ?? { materials: 33.33, labor: 33.33, profit: 33.33 },
        branding: (settingMap["document_branding"] as Record<string, string>) ?? {},
        defaultMarkup: ((settingMap["default_markup"] as { percent?: number })?.percent ?? 40) as number,
      };
    },
  });
}

export type EstimateVersionRow = {
  id: string;
  estimate_id: string;
  version_number: number;
  status: string;
  selling_price: number;
  projected_cost: number;
  projected_profit: number;
  projected_margin: number;
  projected_markup: number;
  revision_reason: string | null;
  source_version_id: string | null;
  notes: string | null;
  locked_at: string | null;
  created_at: string;
};

export function useEstimate(estimateId: string) {
  return useQuery({
    queryKey: ["estimate", estimateId],
    queryFn: async () => {
      const { data: estimate, error } = await supabase
        .from("estimates")
        .select("*, opportunity:opportunity_id(id, name, opportunity_code), contact:contact_id(id, first_name, last_name), company:company_id(id, name), property:property_id(id, address, city, state)")
        .eq("id", estimateId)
        .maybeSingle();
      if (error) throw error;
      const { data: versions } = await supabase
        .from("estimate_versions")
        .select("*")
        .eq("estimate_id", estimateId)
        .order("version_number", { ascending: false });
      return { estimate, versions: (versions ?? []) as EstimateVersionRow[] };
    },
    enabled: Boolean(estimateId),
  });
}

export function useVersionDetail(versionId: string | undefined) {
  return useQuery({
    queryKey: ["estimate-version", versionId],
    queryFn: async () => {
      const [scopes, factorApps] = await Promise.all([
        supabase.from("estimate_scopes").select("*").eq("version_id", versionId!).order("sort_order"),
        supabase.from("estimate_factor_applications").select("*").eq("version_id", versionId!).order("sort_order"),
      ]);
      const scopeIds = (scopes.data ?? []).map((s) => s.id);
      const lines = scopeIds.length
        ? await supabase.from("estimate_cost_lines").select("*").in("scope_id", scopeIds).order("sort_order")
        : { data: [] as never[] };
      return {
        scopes: scopes.data ?? [],
        lines: (lines.data ?? []) as EstimateCostLineRow[],
        factorApps: factorApps.data ?? [],
      };
    },
    enabled: Boolean(versionId),
  });
}

export type EstimateCostLineRow = {
  id: string;
  scope_id: string;
  line_type: string;
  responsibility: string;
  description: string;
  material_id: string | null;
  vendor_id: string | null;
  labor_class_id: string | null;
  subcontractor_id: string | null;
  cost_category_id: string | null;
  quantity: number;
  unit_code: string;
  crew_size: number;
  duration: number;
  unit_cost: number;
  waste_factor: number;
  burden_factor: number;
  markup_percent: number;
  allowance_amount: number;
  selected_actual_cost: number | null;
  includes_labor: boolean;
  includes_materials: boolean;
  includes_equipment: boolean;
  rate_snapshot: Record<string, unknown>;
  notes: string | null;
  sort_order: number;
};

type ScopeRow = { id: string; name: string; quantity: number; unit_code: string; execution_method: string; commercial_class: string };
type FactorAppRow = {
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
  includedOptionalScopeIds: string[],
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

export async function nextEstimateCode(): Promise<string> {
  const { count } = await supabase.from("estimates").select("id", { count: "exact", head: true });
  return `DPG-E-${String((count ?? 0) + 1).padStart(4, "0")}`;
}

/** Version plus its estimate header, used by the proposal engine. */
export function useProposalSource(versionId: string) {
  return useQuery({
    queryKey: ["proposal-source", versionId],
    queryFn: async () => {
      const { data: version, error } = await supabase
        .from("estimate_versions")
        .select("*")
        .eq("id", versionId)
        .maybeSingle();
      if (error) throw error;
      if (!version) return null;
      const { data: estimate } = await supabase
        .from("estimates")
        .select("*, contact:contact_id(first_name, last_name), company:company_id(name), property:property_id(address, city, state, postal_code)")
        .eq("id", version.estimate_id)
        .maybeSingle();
      return { version: version as EstimateVersionRow, estimate };
    },
    enabled: Boolean(versionId),
  });
}
