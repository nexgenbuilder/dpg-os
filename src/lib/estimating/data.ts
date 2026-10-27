import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { applyCurrentLaborRates } from "./catalog";
import type { TargetEconomics } from "./types";
export { buildEstimateInput } from "./input";

export function useEstimatingCatalog(includeArchived = false) {
  return useQuery({
    queryKey: includeArchived ? ["estimating-catalog", "management"] : ["estimating-catalog"],
    staleTime: 60_000,
    queryFn: async () => {
      const [
        units,
        classes,
        materials,
        vendors,
        rates,
        labor,
        subs,
        factors,
        categories,
        settings,
        laborRates,
      ] = await Promise.all([
        supabase.from("measurement_units").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("material_classes").select("*").order("sort_order"),
        supabase
          .from("materials")
          .select("*")
          .in("is_active", includeArchived ? [true, false] : [true])
          .order("name"),
        supabase
          .from("vendors")
          .select("*")
          .in("is_active", includeArchived ? [true, false] : [true])
          .order("name"),
        supabase
          .from("vendor_material_rates")
          .select("*")
          .eq("is_current", true)
          .lte("effective_date", new Date().toISOString().slice(0, 10))
          .or(
            `expiration_date.is.null,expiration_date.gte.${new Date().toISOString().slice(0, 10)}`,
          ),
        supabase
          .from("labor_classes")
          .select("*")
          .in("is_active", includeArchived ? [true, false] : [true])
          .order("sort_order"),
        includeArchived
          ? supabase.from("subcontractors").select("*").order("name")
          : supabase.from("subcontractors").select("*").eq("status", "ACTIVE").order("name"),
        supabase.from("factors").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("cost_categories").select("*").eq("is_active", true).order("sort_order"),
        supabase.from("company_settings").select("setting_key, setting_value"),
        supabase
          .from("labor_rates")
          .select("*")
          .eq("is_current", true)
          .lte("effective_date", new Date().toISOString().slice(0, 10))
          .or(
            `expiration_date.is.null,expiration_date.gte.${new Date().toISOString().slice(0, 10)}`,
          )
          .order("effective_date", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);
      for (const response of [
        units,
        classes,
        materials,
        vendors,
        rates,
        labor,
        subs,
        factors,
        categories,
        settings,
        laborRates,
      ]) {
        if (response.error) throw response.error;
      }
      const settingMap = Object.fromEntries(
        (settings.data ?? []).map((s) => [s.setting_key, s.setting_value]),
      );
      return {
        units: units.data ?? [],
        materialClasses: classes.data ?? [],
        materials: materials.data ?? [],
        vendors: vendors.data ?? [],
        vendorRates: (rates.data ?? []).filter(
          (rate) =>
            includeArchived ||
            (materials.data?.some((m) => m.id === rate.material_id) &&
              vendors.data?.some((v) => v.id === rate.vendor_id)),
        ),
        laborRates: laborRates.data ?? [],
        laborClasses: applyCurrentLaborRates(labor.data ?? [], laborRates.data ?? []),
        subcontractors: subs.data ?? [],
        factors: factors.data ?? [],
        costCategories: categories.data ?? [],
        targets: (settingMap["target_economics"] as unknown as TargetEconomics) ?? {
          materials: 33.33,
          labor: 33.33,
          profit: 33.33,
        },
        branding: (settingMap["document_branding"] as Record<string, string>) ?? {},
        defaultMarkup: ((settingMap["default_markup"] as { percent?: number })?.percent ??
          40) as number,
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
  /** Frozen customer-facing branding captured at approval; null until approved. */
  proposal_branding: Record<string, unknown> | null;
};

export function useEstimate(estimateId: string) {
  return useQuery({
    queryKey: ["estimate", estimateId],
    queryFn: async () => {
      const { data: estimate, error } = await supabase
        .from("estimates")
        .select(
          "*, opportunity:opportunity_id(id, name, opportunity_code), contact:contact_id(id, first_name, last_name), company:company_id(id, name), property:property_id(id, address, city, state)",
        )
        .eq("id", estimateId)
        .maybeSingle();
      if (error) throw error;
      const { data: versions, error: versionsError } = await supabase
        .from("estimate_versions")
        .select("*")
        .eq("estimate_id", estimateId)
        .order("version_number", { ascending: false });
      if (versionsError) throw versionsError;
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
        supabase
          .from("estimate_scopes")
          .select("*")
          .eq("version_id", versionId!)
          .order("sort_order"),
        supabase
          .from("estimate_factor_applications")
          .select("*")
          .eq("version_id", versionId!)
          .order("sort_order"),
      ]);
      if (scopes.error) throw scopes.error;
      if (factorApps.error) throw factorApps.error;
      const scopeIds = (scopes.data ?? []).map((s) => s.id);
      const lines = scopeIds.length
        ? await supabase
            .from("estimate_cost_lines")
            .select("*")
            .in("scope_id", scopeIds)
            .order("sort_order")
        : { data: [] as never[], error: null };
      if (lines.error) throw lines.error;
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
  basis?: string | null;
  basis_source_ref?: string | null;
  sort_order: number;
};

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
      const { data: estimate, error: estimateError } = await supabase
        .from("estimates")
        .select(
          "*, contact:contact_id(first_name, last_name, email), company:company_id(name), property:property_id(address, city, state, postal_code)",
        )
        .eq("id", version.estimate_id)
        .maybeSingle();
      if (estimateError) throw estimateError;
      return { version: version as EstimateVersionRow, estimate };
    },
    enabled: Boolean(versionId),
  });
}
