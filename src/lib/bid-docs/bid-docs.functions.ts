import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Extracts a bid document's text with AI so Ask DPG can quote it. */
export const readBidDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { readBidDocument } = await import("./bid-docs.server");
    return readBidDocument(context.supabase, context.userId, data.id);
  });
