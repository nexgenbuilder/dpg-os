import {portalTools} from "./portal-tools.server";
import {hasEmployeeOperation} from "../agent-core/employee-packs";
import {assertEmployeeOperation} from "../agent-core/employee-pack-auth.server";
import { tool, type ToolSet } from "ai";
import type { z } from "zod";
import { buildBusinessOperations, TOOL_LABELS, WRITE_TOOLS, type WriteToolName } from "../agent-core/operations.server";
import { checkVoiceApproval, SENSITIVE_VOICE_TOOLS } from "./voice-confirm";
import type { AssistantContext } from "./context.server";

// Keep existing imports working while the business operations become independent of AI SDK.
export { cleanEmail, digits, projectTypes, rankMatches, TOOL_LABELS, WRITE_TOOLS } from "../agent-core/operations.server";
export type { WriteToolName } from "../agent-core/operations.server";

/** AI SDK adapter for existing Ask DPG chat and voice. No inference is performed by the registry. */
export function buildBusinessTools(ctx: AssistantContext): ToolSet {
  const operations = buildBusinessOperations(ctx, true);
  const out: ToolSet = {};
  for (const [name, operation] of Object.entries(operations)) {
    if(!hasEmployeeOperation(ctx.roles,name))continue;
    out[name] = tool({
      description: operation.description,
      inputSchema: operation.inputSchema as z.ZodTypeAny,
      ...(operation.needsApproval === true ? { needsApproval: true } : {}),
      execute: async (input: unknown, options: { toolCallId: string }) => {
        await assertEmployeeOperation(ctx,name);
        return operation.invoke(input, options);
      },
    }) as never;
  }
  return out;
}

export function buildPortalTools(ctx: AssistantContext): ToolSet {
  return {...buildBusinessTools(ctx), ...portalTools(ctx)};
}

export type ProposedAction = { id: string; tool: WriteToolName; label: string; args: Record<string, unknown> };

/**
 * Voice versions of the write tools: same inputs, but they only record a
 * proposal and show an approval card on screen. Nothing runs from speech alone.
 */
export function buildVoiceProposalTools(ctx: AssistantContext, conversationId: string | undefined, onProposed: (action: ProposedAction) => void): ToolSet {
  const all = buildBusinessTools(ctx);
  const out: ToolSet = {};
  for (const name of WRITE_TOOLS) {
    const base = all[name] as { description?: string; inputSchema: never } | undefined;
    if(!base)continue;
    out[name] = tool({
      description: `${base.description ?? ""} In a voice call this puts an approval card on the person's screen. Read back exactly what will happen, then say they can tap Approve, or, if hands-free is on, say "approve" or "cancel".${SENSITIVE_VOICE_TOOLS.has(name) ? " This one affects pricing, so after they say approve, ask them to confirm once more." : ""} Never claim it is done until they approve.`,
      inputSchema: base.inputSchema,
      execute: async (args: Record<string, unknown>) => {
        await assertEmployeeOperation(ctx,name);
        const id = `voice_${crypto.randomUUID()}`;
        const { error } = await ctx.supabase.from("ai_action_requests").insert({
          tool_call_id: id, tool: name, user_id: ctx.userId, conversation_id: conversationId ?? null, args: args as never, source: "voice",
        });
        if (error) return { proposed: false, message: "The approval card could not be created." };
        onProposed({ id, tool: name, label: TOOL_LABELS[name] ?? name, args });
        return { proposed: true, message: "Shown on screen. Nothing is saved until they tap Approve (within 15 minutes)." };
      },
    }) as never;
  }
  return out;
}

/** Runs or cancels a voice-proposed action after the person decides on screen. */
export async function decideVoiceAction(
  ctx: AssistantContext,
  id: string,
  approved: boolean,
  spoken?: { phrases: string[] },
) {
  const { data: row } = await ctx.supabase
    .from("ai_action_requests")
    .select("tool, args, source, used_at")
    .eq("tool_call_id", id)
    .eq("user_id",ctx.userId)
    .maybeSingle();
  if (!row || row.source !== "voice" || !row.args) return { ok: false, message: "This approval could not be found." };
  const via = spoken ? "voice" : "tap";
  const phrase = spoken ? spoken.phrases.join(" | ").slice(0, 400) : null;
  if (!approved) {
    await ctx.supabase.from("ai_action_requests").update({ used_at: new Date().toISOString(), outcome: "cancelled", decided_via: via, voice_phrase: phrase }).eq("tool_call_id", id).eq("user_id",ctx.userId).is("used_at", null);
    return { ok: true, message: "Cancelled. Nothing was saved." };
  }
  if (spoken) {
    const check = checkVoiceApproval(row.tool, spoken.phrases);
    if (!check.ok) return { ok: false, message: check.message };
  }
  const t = buildBusinessTools(ctx)[row.tool] as { execute?: (a: unknown, o: unknown) => Promise<unknown> } | undefined;
  if (!t?.execute) return { ok: false, message: "This action is not available." };
  if (!row.used_at) await ctx.supabase.from("ai_action_requests").update({ decided_via: via, voice_phrase: phrase }).eq("tool_call_id", id).eq("user_id",ctx.userId).is("used_at", null);
  const result = (await t.execute(row.args, { toolCallId: id, messages: [] })) as Record<string, unknown>;
  return { ok: Boolean(result["created"] || result["changed"]), result };
}

