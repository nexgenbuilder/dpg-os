import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

import {
  ASSISTANT_CHAT_MODEL,
  createAssistantProvider,
  getLovableAiGatewayRunId,
  openaiResponsesOptions,
  withLovableAiGatewayRunIdHeader,
} from "./gateway.server.ts";
import {
  AssistantAuthError,
  loadConversation,
  bidConversationNote,
  readAssistantContext,
  type AssistantContext,
} from "./context.server.ts";
import { buildPortalTools, WRITE_TOOLS } from "./tools.server.ts";
import { ASSISTANT_SYSTEM_PROMPT, contextNote } from "./prompt.server.ts";
import { newBoundApprovals } from "./approvals";

const MAX_TURNS = 60;

type MessageRow = Database["public"]["Tables"]["assistant_messages"]["Insert"];

function statusOf(error: unknown): number {
  const record = error as { statusCode?: unknown; status?: unknown };
  if (typeof record?.statusCode === "number") return record.statusCode;
  if (typeof record?.status === "number") return record.status;
  return 500;
}

function messageOf(error: unknown): string {
  if (error instanceof AssistantAuthError) return error.message;
  const raw = error instanceof Error ? error.message : "";
  const status = statusOf(error);
  if (status === 401) return "Your session expired. Please sign in again.";
  if (status === 402 || status === 403) {
    return raw || "The assistant is paused: workspace AI access or credits are unavailable.";
  }
  if (status === 404) return "The assistant's model is not available right now.";
  if (status === 429) return "The assistant is busy right now. Please try again in a moment.";
  if (status >= 500) return "The assistant could not reach the AI service. Please try again.";
  return raw || "The assistant could not answer. Please try again.";
}

function textOf(message: UIMessage): string {
  return (message.parts ?? [])
    .filter((part) => part.type === "text" && typeof (part as { text?: unknown }).text === "string")
    .map((part) => (part as { text: string }).text)
    .join(" ")
    .trim();
}

async function savedIds(supabase: AssistantContext["supabase"], conversationId: string) {
  const { data } = await supabase
    .from("assistant_messages")
    .select("content")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(1000);
  // Latest saved copy of each message id (rows are append-only, oldest first).
  const ids = new Map<string, string>();
  for (const row of data ?? []) {
    const content = row.content as unknown as { id?: unknown };
    if (typeof content?.id === "string") ids.set(content.id, JSON.stringify(row.content));
  }
  return ids;
}

async function persist(
  ctx: AssistantContext,
  conversationId: string,
  messages: UIMessage[],
): Promise<void> {
  const existing = await savedIds(ctx.supabase, conversationId);
  const rows: MessageRow[] = [];
  for (const message of messages) {
    if (!message?.id) continue;
    if (message.role !== "user" && message.role !== "assistant") continue;
    if (!message.parts?.length) continue;
    const saved = existing.get(message.id);
    // New message, or an assistant message that changed (e.g. approval answered).
    if (saved !== undefined && (message.role !== "assistant" || saved === JSON.stringify(message))) continue;
    rows.push({
      conversation_id: conversationId,
      role: message.role,
      content: message as never,
    });
    existing.set(message.id, JSON.stringify(message));
  }
  if (rows.length === 0) return;

  const { error } = await ctx.supabase.from("assistant_messages").insert(rows);
  if (error) {
    console.error("assistant message save failed", error.message);
    return;
  }

  const firstUser = messages.find((message) => message.role === "user");
  const label = firstUser ? textOf(firstUser).slice(0, 60) : "";
  await ctx.supabase
    .from("assistant_conversations")
    .update({
      updated_at: new Date().toISOString(),
      last_message_at: new Date().toISOString(),
      ...(label ? { title: label } : {}),
    })
    .eq("id", conversationId);
}

export async function handleChat(request: Request): Promise<Response> {
  let ctx: AssistantContext | undefined;
  try {
    ctx = await readAssistantContext(request);

    const body = await request.json().catch(() => null);
    const parsed = z
      .object({
        conversationId: z.string().uuid(),
        messages: z.array(z.unknown()).min(1),
        openWorkspace: z
          .object({
            kind: z.enum(["estimate", "proposal", "invoice", "change_order", "work_order"]),
            id: z.string().min(1),
            label: z.string().optional(),
          })
          .nullable()
          .optional(),
      })
      .safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "The assistant request was incomplete." }, { status: 400 });
    }

    const { conversationId } = parsed.data;
    if (parsed.data.openWorkspace) {
      ctx.openWorkspace = parsed.data.openWorkspace.label
        ? { kind: parsed.data.openWorkspace.kind, id: parsed.data.openWorkspace.id, label: parsed.data.openWorkspace.label }
        : { kind: parsed.data.openWorkspace.kind, id: parsed.data.openWorkspace.id };
    }
    const conversation = await loadConversation(ctx.supabase, conversationId);
    const bidNote = await bidConversationNote(ctx, conversation);
    const messages = (parsed.data.messages as UIMessage[]).slice(-MAX_TURNS);

    // The turn the person just sent is stored before the model runs, so an
    // interrupted answer never loses the question.
    await persist(ctx, conversationId, messages.filter((message) => message.role === "user"));

    const tools = buildPortalTools(ctx);
    const modelMessages = await convertToModelMessages(messages, {
      tools,
      ignoreIncompleteToolCalls: true,
    });

    const started = Date.now();
    const logUsage = (status: string, usage?: { inputTokens?: number | undefined; outputTokens?: number | undefined }, error?: string) =>
      ctx!.supabase
        .from("ai_usage_events")
        .insert({
          user_id: ctx!.userId,
          conversation_id: conversationId,
          surface: "chat",
          model: ASSISTANT_CHAT_MODEL,
          input_tokens: usage?.inputTokens ?? 0,
          output_tokens: usage?.outputTokens ?? 0,
          duration_ms: Date.now() - started,
          status,
          error: error ? error.slice(0, 300) : null,
        })
        .then(({ error: e }) => e && console.error("usage log failed", e.message));
    const { provider, runIdFetch } = createAssistantProvider(getLovableAiGatewayRunId(request));
    const result = streamText({
      model: provider.responses(ASSISTANT_CHAT_MODEL),
      system: `${ASSISTANT_SYSTEM_PROMPT}\n\n${contextNote({
        fullName: ctx.fullName,
        roles: ctx.roles,
        recordKind: conversation.context_type,
        recordLabel: conversation.context_id ? "a record opened from this page" : null,
        openWorkspace: ctx.openWorkspace ?? null,
      })}\n\n${bidNote}`,
      messages: modelMessages,
      tools,
      stopWhen: stepCountIs(50),
      abortSignal: request.signal,
      maxRetries: 0,
      providerOptions: openaiResponsesOptions(),
      onFinish: async ({ totalUsage }) => {
        await logUsage("ok", totalUsage);
      },
      onError: async ({ error }) => {
        await logUsage("error", undefined, messageOf(error));
      },
      onAbort: async () => {
        await logUsage("cancelled");
      },
    });

    const response = result.toUIMessageStreamResponse({
      originalMessages: messages,
      // Without a generated id the finished answer cannot be saved or deduped.
      generateMessageId: () => `msg_${crypto.randomUUID()}`,
      sendReasoning: true,
      onError: (error) => messageOf(error),
      onFinish: async ({ messages: allMessages }) => {
        await persist(ctx!, conversationId, allMessages).catch((error) =>
          console.error("assistant message save failed", error),
        );
        // Start the 15-minute clock for every new approval card.
        const pending = newBoundApprovals(allMessages,messages).filter(p=>(p.tool==="send_team_message" || (WRITE_TOOLS as readonly string[]).includes(p.tool)));
        if (pending.length) {
          const { error } = await ctx!.supabase.from("ai_action_requests").upsert(
            pending.map((p) => ({ tool_call_id: p.toolCallId, tool: p.tool, user_id: ctx!.userId, conversation_id: conversationId, args:p.args as never })),
            { onConflict: "tool_call_id", ignoreDuplicates: true },
          );
          if (error) console.error("approval request save failed", error.message);
        }
      },
    });

    return await withLovableAiGatewayRunIdHeader(response, runIdFetch);
  } catch (error) {
    const status = error instanceof AssistantAuthError ? error.status : statusOf(error);
    return Response.json({ error: messageOf(error) }, { status: status === 200 ? 500 : status });
  }
}