import type { SupabaseClient } from "@supabase/supabase-js";
import { streamText } from "ai";

import type { Database } from "@/integrations/supabase/types";
import { ASSISTANT_CHAT_MODEL, createAssistantProvider } from "@/lib/assistant/gateway.server";

const PROMPT = `Transcribe the readable text of this construction document (plan, survey, quote, site notes) for DPG Outdoor Living.
Keep measurements, quantities, units, page/sheet labels and notes exactly as written. Use plain lines, no commentary. If a part is unreadable write [unreadable]. Never add information that is not in the document.`;

/** Reads a PDF or image with AI and stores its text on the document so Ask DPG can cite it. */
export async function readBidDocument(supabase: SupabaseClient<Database>, userId: string, id: string) {
  const { data: doc } = await supabase.from("bid_documents").select("id, storage_path, mime_type, title").eq("id", id).maybeSingle();
  if (!doc?.storage_path) throw new Error("That document was not found or has no file.");
  const mime = doc.mime_type ?? "";
  if (!(mime === "application/pdf" || mime.startsWith("image/"))) throw new Error("Only PDFs and images can be read with AI.");
  const { data: blob, error } = await supabase.storage.from("bid-documents").download(doc.storage_path);
  if (error || !blob) throw new Error("The file could not be read.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const started = Date.now();
  const { provider } = createAssistantProvider();
  const result = streamText({
    model: provider.responses(ASSISTANT_CHAT_MODEL),
    maxRetries: 0,
    providerOptions: { openai: { store: false, reasoningEffort: "low" } },
    messages: [{
      role: "user",
      content: [
        { type: "text", text: `${PROMPT}\n\nTitle: ${doc.title}` },
        mime === "application/pdf"
          ? { type: "file", data: bytes, mediaType: mime, filename: doc.title }
          : { type: "image", image: bytes, mediaType: mime },
      ],
    }],
  });
  const text = (await result.text).slice(0, 100000);
  const usage = await result.totalUsage;
  await supabase.from("ai_usage_events").insert({
    user_id: userId, surface: "bid_documents", model: ASSISTANT_CHAT_MODEL,
    input_tokens: usage.inputTokens ?? 0, output_tokens: usage.outputTokens ?? 0,
    duration_ms: Date.now() - started, status: "ok",
  });
  const { error: upErr } = await supabase.from("bid_documents").update({ content_text: text }).eq("id", id);
  if (upErr) throw new Error(upErr.message);
  return { length: text.length };
}
