import { createOpenAI } from "@ai-sdk/openai";

import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "./run-id.ts";

// Resolved from the authenticated workspace model listing on 2026-10-11:
// openai/gpt-6-astra (responses, zero retention), openai/gpt-live-1 (live, zero
// retention) and openai/gpt-transcribe (transcription, zero retention).
export const LOVABLE_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
export const ASSISTANT_CHAT_MODEL = "openai/gpt-6-astra";
export const LIVE_VOICE_MODEL = "openai/gpt-live-1";
export const SPEECH_TO_TEXT_MODEL = "openai/gpt-transcribe";

export function gatewayAPIBase(baseURL: string = LOVABLE_GATEWAY_URL) {
  return `${baseURL.replace(/\/+$/, "").replace(/\/v1$/, "")}/v1`;
}

export function lovableApiKey(): string {
  if (process.env["DPG_PAID_AI_ENABLED"] !== "yes") throw new Error("Paid AI is disabled.");
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) {
    throw new Error("DPG Intelligence is not connected yet: the AI key is missing on the server.");
  }
  return key;
}

/**
 * Creates the assistant's model provider for one request. The run ID that the
 * gateway mints stays with this request only; nothing is shared between calls.
 */
export function createAssistantProvider(initialRunId?: string) {
  const apiKey = lovableApiKey();
  const runIdFetch = createLovableAiGatewayRunIdFetch(initialRunId);
  const provider = createOpenAI({
    baseURL: gatewayAPIBase(),
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: runIdFetch.fetch,
  });
  return { provider, runIdFetch, apiKey };
}

/**
 * One request-options block for the Responses endpoint. `store: false` keeps the
 * gateway stateless, and the reasoning lines are what make thinking stream.
 */
export function openaiResponsesOptions(model: string = ASSISTANT_CHAT_MODEL) {
  const reasons = model !== "openai/chat-latest";
  return {
    openai: {
      store: false,
      ...(reasons
        ? {
            forceReasoning: true,
            reasoningEffort: "medium" as const,
            reasoningSummary: "auto" as const,
            include: ["reasoning.encrypted_content" as const],
          }
        : {}),
    },
  };
}

export {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
};
