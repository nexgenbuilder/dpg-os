import { createFileRoute } from "@tanstack/react-router";

const MAX_BYTES = 20 * 1024 * 1024;

export const Route = createFileRoute("/api/transcribe")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { readAssistantContext, AssistantAuthError } = await import(
          "@/lib/assistant/context.server"
        );
        const { gatewayAPIBase, lovableApiKey, SPEECH_TO_TEXT_MODEL } = await import(
          "@/lib/assistant/gateway.server"
        );
        try {
          await readAssistantContext(request);
        } catch (error) {
          const status = error instanceof AssistantAuthError ? error.status : 401;
          return Response.json({ error: "Please sign in again." }, { status });
        }
        const declared = Number(request.headers.get("content-length") ?? 0);
        if (declared > MAX_BYTES) {
          return Response.json({ error: "That recording is too long." }, { status: 413 });
        }
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        if (!(file instanceof File) || !file.size || file.size > MAX_BYTES || !file.type.startsWith("audio/")) {
          return Response.json({ error: "No usable recording was received." }, { status: 400 });
        }
        const key = lovableApiKey();
        const upstream = new FormData();
        upstream.append("model", SPEECH_TO_TEXT_MODEL);
        upstream.append("file", file, file.name || "recording.wav");
        upstream.append("response_format", "json");
        upstream.append("stream", "true");
        upstream.append("languages", "en");
        upstream.append("keywords", "DPG, pavers, hardscape, pergola, change order, proposal");
        const response = await fetch(`${gatewayAPIBase()}/audio/transcriptions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
          body: upstream,
          signal: request.signal,
        });
        return new Response(response.body, {
          status: response.status,
          headers: { "content-type": response.headers.get("content-type") ?? "text/event-stream" },
        });
      },
    },
  },
});
