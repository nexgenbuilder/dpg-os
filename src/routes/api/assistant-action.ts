import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AssistantAuthError, readAssistantContext } from "@/lib/assistant/context.server";
import { decideVoiceAction } from "@/lib/assistant/tools.server";

export const Route = createFileRoute("/api/assistant-action")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ctx = await readAssistantContext(request);
          const parsed = z
            .object({
              id: z.string().min(6).max(80),
              approved: z.boolean(),
              via: z.enum(["tap", "voice"]).optional(),
              phrases: z.array(z.string().max(200)).max(4).optional(),
            })
            .safeParse(await request.json().catch(() => null));
          if (!parsed.success) return Response.json({ ok: false, message: "Incomplete request." }, { status: 400 });
          const { id, approved, via, phrases } = parsed.data;
          const spoken = via === "voice" ? { phrases: phrases ?? [] } : undefined;
          return Response.json(await decideVoiceAction(ctx, id, approved, spoken));
        } catch (e) {
          const status = e instanceof AssistantAuthError ? e.status : 500;
          return Response.json({ ok: false, message: e instanceof Error ? e.message : "Failed." }, { status });
        }
      },
    },
  },
});
