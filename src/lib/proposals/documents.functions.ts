import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const generateProposalPdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ versionId: z.string().uuid(), template: z.enum(["luxury"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { generateProposalDocument } = await import("./documents.server");
    const origin = new URL(getRequest().url).origin;
    return generateProposalDocument(context.supabase, context.userId, data.versionId, data.template, origin);
  });

export const proposalDocumentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { signedDocumentUrl } = await import("./documents.server");
    return { url: await signedDocumentUrl(context.supabase, data.documentId) };
  });
