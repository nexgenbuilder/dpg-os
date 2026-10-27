import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Runs AI tagging for one asset and stores suggestions for review. */
export const analyzeMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ mediaId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { analyzeMedia } = await import("./media-ai.server");
    return analyzeMedia(context.supabase, context.userId, data.mediaId);
  });
