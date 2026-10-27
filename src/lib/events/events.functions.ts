import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Unified project timeline: events projected from the existing CRM records, RLS applies. */
export const listProjectEventsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ projectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadProjectEvents } = await import("./events.server");
    return loadProjectEvents(context.supabase, { projectId: data.projectId });
  });
