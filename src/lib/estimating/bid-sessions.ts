import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type BidStartInput = { versionId?: string; opportunityId?: string; projectId?: string; name?: string };

export async function startBidSession(input: BidStartInput) {
  const { data, error } = await supabase.rpc("start_bid_session", {
    ...(input.versionId ? { _version_id: input.versionId } : {}),
    ...(input.opportunityId ? { _opportunity_id: input.opportunityId } : {}),
    ...(input.projectId ? { _project_id: input.projectId } : {}),
    ...(input.name?.trim() ? { _name: input.name.trim() } : {}),
  });
  if (error) throw new Error(error.message);
  const result = data?.[0];
  if (!result) throw new Error("The saved bid session could not be opened.");
  return result;
}

export function bidSessionsQueryOptions(versionId: string) {
  return queryOptions({
    queryKey: ["bid-sessions", versionId],
    queryFn: async () => {
      const { data, error } = await supabase.from("bid_sessions")
        .select("*, creator:created_by(full_name)")
        .eq("estimate_version_id", versionId)
        .order("updated_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}