import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type ChangeOrder = Tables<"change_orders">;
export type ChangeOrderBudgetRow = Pick<ChangeOrder, "project_id" | "amount" | "status"> & {
  cost_impact: number | null;
};

type SchemaError = {
  code?: string;
  message?: string;
  details?: string | null;
};

/**
 * New project tracking migrations are applied separately from the frontend
 * source. Keep the existing CRM usable while that additive migration is
 * pending, but never hide unrelated database errors.
 */
export function isProjectSchemaPending(error: SchemaError | null | undefined) {
  if (!error) return false;
  return (
    ["42703", "42P01", "PGRST202", "PGRST204", "PGRST205"].includes(error.code ?? "") ||
    /column .* (does not exist|not found)|relation .* does not exist|function .* (does not exist|not found)|could not find (the )?(table|column)|schema cache/i.test(
      `${error.message ?? ""} ${error.details ?? ""}`,
    )
  );
}

export async function loadChangeOrderBudgetRows(): Promise<{
  data: ChangeOrderBudgetRow[];
  schemaReady: boolean;
}> {
  const current = await supabase
    .from("change_orders")
    .select("project_id, amount, cost_impact, status");
  if (!current.error) {
    return { data: (current.data ?? []) as ChangeOrderBudgetRow[], schemaReady: true };
  }
  if (!isProjectSchemaPending(current.error)) throw current.error;

  const legacy = await supabase.from("change_orders").select("project_id, amount, status");
  if (legacy.error) throw legacy.error;
  return {
    data: (legacy.data ?? []).map((row) => ({
      ...row,
      cost_impact: null,
    })) as ChangeOrderBudgetRow[],
    schemaReady: false,
  };
}

export async function loadProjectMaterials(projectId?: string): Promise<{
  data: Tables<"project_materials">[];
  schemaReady: boolean;
}> {
  let query = supabase.from("project_materials").select("*").order("created_at");
  if (projectId) query = query.eq("project_id", projectId);
  const result = await query;
  if (!result.error)
    return { data: (result.data ?? []) as Tables<"project_materials">[], schemaReady: true };
  if (isProjectSchemaPending(result.error)) return { data: [], schemaReady: false };
  throw result.error;
}

export async function loadOriginalProjectBudget(projectId: string): Promise<{
  data: Tables<"project_original_budgets"> | null;
  schemaReady: boolean;
}> {
  const result = await supabase
    .from("project_original_budgets")
    .select("*")
    .eq("project_id", projectId)
    .maybeSingle();
  if (!result.error) {
    return {
      data: (result.data ?? null) as Tables<"project_original_budgets"> | null,
      schemaReady: true,
    };
  }
  if (isProjectSchemaPending(result.error)) return { data: null, schemaReady: false };
  throw result.error;
}

export async function loadProjectChangeOrders(projectId: string): Promise<{
  data: ChangeOrder[];
  schemaReady: boolean;
}> {
  const current = await supabase
    .from("change_orders")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at");
  if (!current.error) return { data: (current.data ?? []) as ChangeOrder[], schemaReady: true };
  if (!isProjectSchemaPending(current.error)) throw current.error;

  const legacy = await supabase
    .from("change_orders")
    .select(
      "id, project_id, code, description, amount, status, approved_at, created_by, created_at",
    )
    .eq("project_id", projectId)
    .order("created_at");
  if (legacy.error) throw legacy.error;
  return {
    data: (legacy.data ?? []).map((row) => ({
      ...row,
      cost_impact: null,
      cost_notes: "",
      is_legacy: true,
      revision: 0,
      updated_at: row.created_at,
      approved_on: null,
      approved_by: null,
      approval_reference: null,
      approval_review_token: null,
      cost_recorded_by: null,
      cost_recorded_at: null,
      adjusts_change_order_id: null,
    })) as ChangeOrder[],
    schemaReady: false,
  };
}
