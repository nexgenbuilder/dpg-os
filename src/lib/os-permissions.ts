import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "./os-session";

/** Read the server's actual write policy; navigation visibility is not write permission. */
export function useCanWrite(
  module: "crm" | "estimating" | "projects" | "inventory" | "finance" | "blog" | "work",
) {
  const { data: session } = useOsSession();
  return useQuery({
    queryKey: ["os-can-write", session?.userId, module],
    enabled: Boolean(session?.userId),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("can_write", { _module: module });
      if (error) throw error;
      return data === true;
    },
  });
}
