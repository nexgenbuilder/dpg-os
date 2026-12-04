import { createServerFn } from "@tanstack/react-start";
import { streamText } from "ai";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  ASSISTANT_CHAT_MODEL,
  createAssistantProvider,
  openaiResponsesOptions,
} from "@/lib/assistant/gateway.server";

function parseJsonBlock(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) return {};
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function runVisionJson(prompt: string, imageDataUrl: string) {
  const { provider } = createAssistantProvider();
  const result = streamText({
    model: provider.responses(ASSISTANT_CHAT_MODEL),
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image", image: imageDataUrl },
        ],
      },
    ],
    maxRetries: 0,
    providerOptions: openaiResponsesOptions(),
  });
  let text = "";
  for await (const chunk of result.textStream) text += chunk;
  return parseJsonBlock(text);
}

export const extractReceiptFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      imageDataUrl: z.string().min(20).max(5592450).regex(/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/),
      filename: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const permission = await context.supabase.rpc("can_write", { _module: "finance" });
    if (permission.error || !permission.data) throw new Error("Active finance permission required.");
    if (process.env["DPG_RECEIPT_AI_ENABLED"] !== "yes") throw new Error("Receipt recognition is disabled. Enter the expense manually.");
    const parsed = await runVisionJson(
      `Read this receipt or paid invoice image and return ONLY a JSON object with keys: vendor (string), expense_date (YYYY-MM-DD string or today if unclear), amount (number), category (one of: Materials, Subcontractor, Equipment, Fuel & Fleet, Office & Admin, Software, Marketing, Other), description (short string), payment_method (string or empty). Never invent values not visible; leave empty string or 0 if unreadable.`,
      data.imageDataUrl,
    );
    return {
      vendor: typeof parsed["vendor"] === "string" ? parsed["vendor"] : "",
      expense_date:
        typeof parsed["expense_date"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed["expense_date"])
          ? parsed["expense_date"]
          : new Date().toISOString().slice(0, 10),
      amount: Number(parsed["amount"]) || 0,
      category: typeof parsed["category"] === "string" && parsed["category"] ? parsed["category"] : "Other",
      description: typeof parsed["description"] === "string" ? parsed["description"] : "",
      payment_method: typeof parsed["payment_method"] === "string" ? parsed["payment_method"] : "",
    };
  });

export const extractTimesheetFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      imageDataUrl: z.string().min(20).max(5592450).regex(/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/),
      filename: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const permission = await context.supabase.rpc("can_write", { _module: "work" });
    if (permission.error || !permission.data) throw new Error("An active employee is required.");
    if (process.env["DPG_TIMESHEET_AI_ENABLED"] !== "yes") throw new Error("Timesheet recognition is disabled. Enter the hours manually.");
    const parsed = await runVisionJson(
      `Read this construction crew timesheet photo and return ONLY a JSON object: {"entries": [{"worker_name": string, "work_date": "YYYY-MM-DD", "regular_hours": number, "overtime_hours": number, "notes": string}]}. Use today's date (${new Date().toISOString().slice(0, 10)}) if a date is missing. Never invent rows.`,
      data.imageDataUrl,
    );
    const rawList = Array.isArray(parsed["entries"]) ? parsed["entries"] : [];
    const entries = rawList
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
      .map((item) => ({
        worker_name: typeof item["worker_name"] === "string" ? item["worker_name"].trim() : "",
        work_date:
          typeof item["work_date"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item["work_date"])
            ? item["work_date"]
            : new Date().toISOString().slice(0, 10),
        regular_hours: Math.max(0, Number(item["regular_hours"]) || 0),
        overtime_hours: Math.max(0, Number(item["overtime_hours"]) || 0),
        notes: typeof item["notes"] === "string" ? item["notes"] : "",
      }))
      .filter((e) => e.worker_name.length > 0);
    return { entries };
  });

export const draftAgreementFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      documentType: z.enum(["client_contract", "design_agreement"]),
      title: z.string().min(2).max(160),
      notes: z.string().min(5).max(12000),
    }),
  )
  .handler(async ({ data, context }) => {
    const permission = await context.supabase.rpc("can_write", { _module: "work" });
    if (permission.error || !permission.data) throw new Error("An active employee is required.");
    if (process.env["DPG_AGREEMENT_AI_ENABLED"] !== "yes") throw new Error("AI agreement drafting is disabled.");
    const { provider } = createAssistantProvider();
    const kindLabel = data.documentType === "design_agreement" ? "Design Agreement" : "Client Construction Contract";
    const result = streamText({
      model: provider.responses(ASSISTANT_CHAT_MODEL),
      system:
        "You draft clean, professional DPG Outdoor Living documents in plain markdown. Never invent prices, dates, or legal clauses that contradict the provided notes; use [TBD] placeholders for missing client details.",
      prompt: `Draft a ${kindLabel} for DPG Outdoor Living titled "${data.title}" using these notes:\n\n${data.notes}`,
      maxRetries: 0,
      providerOptions: openaiResponsesOptions(),
    });
    let body = "";
    for await (const chunk of result.textStream) body += chunk;
    const bodyMarkdown = body.trim() || `# ${data.title}\n\nDraft could not be generated.`;

    const { data: saved, error } = await context.supabase
      .from("generated_documents")
      .insert({
        document_type: data.documentType,
        title: data.title.trim(),
        body_markdown: bodyMarkdown,
        source_notes: data.notes.trim(),
        status: "draft",
        created_by: context.userId,
      })
      .select("id, title, document_type, status, body_markdown, created_at")
      .single();
    if (error) throw new Error(error.message);
    return saved;
  });