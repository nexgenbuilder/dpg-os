import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * Trusted server-side identity. The database client MUST be scoped to the
 * authenticated employee's RLS session. Never populate this from agent input
 * or substitute an administrator/service-role client.
 */
export type BusinessOperationContext = {
  supabase: SupabaseClient<Database>;
  userId: string;
  email: string;
  fullName: string;
  roles: string[];
  isAdmin: boolean;
};
