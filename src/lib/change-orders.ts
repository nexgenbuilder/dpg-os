import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "./os-session";
import type { Tables } from "@/integrations/supabase/types";
import { isProjectSchemaPending } from "./project-schema";

export type ChangeOrder = Tables<"change_orders">;
export type ChangeOrderPreview = {
  project: Tables<"projects">;
  change_order: ChangeOrder;
  approved_changes: ChangeOrder[];
  review_token: string;
};
export function useCanManageChangeOrders() {
  const { data: session } = useOsSession();
  return useQuery({
    queryKey: ["os-can-manage-changes", session?.userId],
    enabled: Boolean(session?.userId),
    staleTime: 60_000,
    queryFn: async () => {
      const result = await supabase.rpc("can_manage_change_orders");
      if (result.error) {
        if (isProjectSchemaPending(result.error)) return false;
        throw result.error;
      }
      return result.data;
    },
  });
}
export function parseChangeAmount(value: string) {
  if (
    !/^-?\d+(\.\d{1,2})?$/.test(value.trim()) ||
    !Number.isFinite(Number(value)) ||
    Math.abs(Number(value)) > 9999999999.99
  )
    throw new Error(
      "Enter dollar amounts with up to two decimal places. Use zero when there is no change.",
    );
  return Number(value);
}
export const budgetMoney = (value: number | null) =>
  value === null
    ? "Cost not recorded"
    : Number(value).toLocaleString("en-US", { style: "currency", currency: "USD" });
