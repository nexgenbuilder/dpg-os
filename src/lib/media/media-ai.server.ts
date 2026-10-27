import type { SupabaseClient } from "@supabase/supabase-js";
import { Output, streamText } from "ai";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import {
  ASSISTANT_CHAT_MODEL,
  createAssistantProvider,
} from "@/lib/assistant/gateway.server";

import { MEDIA_AI_CATEGORIES, normalizeTags } from "./media-rules";

type Client = SupabaseClient<Database>;

const schema = z
  .object({
    description: z.string().describe("One or two plain sentences describing what the photo shows."),
    tags: z.array(z.string()).describe("5 to 10 short lowercase tags: features, materials, stage, setting."),
    category: z.enum(MEDIA_AI_CATEGORIES),
    quality: z.enum(["good", "blurry", "dark", "low_resolution"]),
  })
  .strict();

const PROMPT = `You are cataloguing photos for DPG Outdoor Living, a design-build company for pools, patios, pavers, outdoor kitchens, pergolas, synthetic lawns and landscaping.
Describe only what is visible. Never guess a customer name or address. Tags must be short (1-3 words), lowercase, about outdoor features, materials (e.g. travertine, pavers, turf, stucco), construction stage, and setting.
Categories: before (site before work), progress (construction under way), completed (finished project), issue (damage, defect, safety concern), material (material samples or deliveries), inspiration (design reference), marketing (styled/lifestyle shot).`;

/**
 * Creates AI suggestions for one asset. Suggestions never overwrite the asset;
 * a person accepts or dismisses them in Media Studio.
 */
export async function analyzeMedia(supabase: Client, userId: string, mediaId: string) {
  const { data: media, error } = await supabase
    .from("media")
    .select("id, storage_path, storage_bucket, mime_type, media_kind, poster_url, filename")
    .eq("id", mediaId)
    .maybeSingle();
  if (error || !media) throw new Error("That asset was not found or you cannot view it.");
  const isVideo = media.media_kind === "video";
  if (isVideo ? !media.poster_url : media.media_kind !== "image" || !media.storage_path) {
    const msg = isVideo
      ? "This video has no cover frame yet, so it can't be read. Tag it by hand."
      : "Only photos and videos can be read.";
    await upsert(supabase, mediaId, { status: "failed", error: msg });
    return { status: "failed" as const, message: msg };
  }
  await upsert(supabase, mediaId, { status: "processing", error: null });

  let bytes: Uint8Array;
  let imageType = media.mime_type ?? "image/jpeg";
  if (isVideo) {
    // Videos are read from their cover frame (poster); the suggestion is still reviewable.
    const res = await fetch(media.poster_url!).catch(() => null);
    if (!res || !res.ok) {
      await upsert(supabase, mediaId, { status: "failed", error: "The video cover frame could not be read." });
      return { status: "failed" as const, message: "The video cover frame could not be read." };
    }
    imageType = res.headers.get("content-type")?.split(";")[0] || "image/jpeg";
    bytes = new Uint8Array(await res.arrayBuffer());
  } else {

  // The caller can read this asset (checked above through their own session);
  // the file itself is read with the server key because some buckets are staff-only.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: blob, error: dl } = await supabaseAdmin.storage
    .from(media.storage_bucket)
    .download(media.storage_path!);
  if (dl || !blob) {
    await upsert(supabase, mediaId, { status: "failed", error: "The file could not be read." });
    return { status: "failed" as const, message: "The file could not be read." };
  }
  bytes = new Uint8Array(await blob.arrayBuffer());
  }

  const started = Date.now();
  const { provider } = createAssistantProvider();
  try {
    const result = streamText({
      model: provider.responses(ASSISTANT_CHAT_MODEL),
      maxRetries: 0,
      output: Output.object({ schema }),
      providerOptions: { openai: { store: false, forceReasoning: true, reasoningEffort: "low" } },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `${PROMPT}${isVideo ? "\n\nThis image is the cover frame of a video; describe the video from it." : ""}\n\nFilename: ${media.filename}` },
            { type: "image", image: bytes, mediaType: imageType },
          ],
        },
      ],
    });
    const out = await result.output;
    const usage = await result.totalUsage;
    await supabase.from("ai_usage_events").insert({
      user_id: userId,
      surface: "media",
      model: ASSISTANT_CHAT_MODEL,
      input_tokens: usage.inputTokens ?? 0,
      output_tokens: usage.outputTokens ?? 0,
      duration_ms: Date.now() - started,
      status: "ok",
    });
    const row = {
      status: "pending" as const,
      description: out.description.slice(0, 600),
      tags: normalizeTags(out.tags),
      category: out.category,
      quality: out.quality,
      model: ASSISTANT_CHAT_MODEL,
      error: null,
    };
    await upsert(supabase, mediaId, row);
    return row;
  } catch (e) {
    const message = (e as Error).message?.slice(0, 300) || "AI processing failed.";
    await supabase.from("ai_usage_events").insert({
      user_id: userId, surface: "media", model: ASSISTANT_CHAT_MODEL,
      duration_ms: Date.now() - started, status: "error", error: message,
    });
    await upsert(supabase, mediaId, { status: "failed", error: message });
    return { status: "failed" as const, message };
  }
}

async function upsert(
  supabase: Client,
  mediaId: string,
  patch: Partial<Database["public"]["Tables"]["media_ai_suggestions"]["Insert"]>,
) {
  await supabase
    .from("media_ai_suggestions")
    .upsert({ media_id: mediaId, ...patch }, { onConflict: "media_id" });
}
