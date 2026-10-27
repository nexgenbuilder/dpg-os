import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/** Total unread team messages across my conversations (muted ones excluded). */
export function useTeamUnread(userId: string | undefined) {
  return useQuery({
    queryKey: ["team-unread", userId],
    enabled: Boolean(userId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("my_team_threads").select("unread, notify");
      if (error) throw error;
      return (data ?? []).filter((t) => t.notify !== "muted").reduce((n, t) => n + (t.unread ?? 0), 0);
    },
  });
}
