import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import type { ChatAddToolApproveResponseFunction, UIMessage } from "ai";
import { ActionPreview } from "@/components/os/action-preview";
import { useQueryClient } from "@tanstack/react-query";
import { BrainIcon, Check, ChevronDownIcon, Copy, DraftingCompassIcon, Loader2, Mic, RotateCcw, ShieldCheck, Square } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type ToolHeaderProps,
} from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { createAssistantTransport } from "@/lib/assistant/conversations";
import { toolLabel } from "@/lib/assistant/labels";
import {
  extractWorkspaceRecordFromToolOutput,
  isWorkspaceCloseOutput,
  type WorkspaceRecordRef,
} from "@/lib/assistant/workspace";
import { useDictation } from "@/hooks/use-dictation";

import { AssistantVoice } from "./assistant-voice";

export function AssistantChat({
  threadId,
  initialMessages,
  contextLabel,
  autoSend,
  openWorkspace,
  onOpenWorkspace,
  onCloseWorkspace,
}: {
  threadId: string;
  initialMessages: UIMessage[];
  contextLabel?: string | null;
  autoSend?: string | null;
  openWorkspace?: WorkspaceRecordRef | null;
  onOpenWorkspace?: (ref: WorkspaceRecordRef) => void;
  onCloseWorkspace?: () => void;
}) {
  const openWorkspaceRef = useRef<WorkspaceRecordRef | null>(openWorkspace ?? null);
  openWorkspaceRef.current = openWorkspace ?? null;
  const transport = useMemo(
    () => createAssistantTransport(threadId, () => openWorkspaceRef.current),
    [threadId],
  );
  const queryClient = useQueryClient();
  const chat = useChat<UIMessage>({
    id: threadId,
    messages: initialMessages,
    transport,
    // After Approve/Cancel, send the decision so the server can run or skip the action.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    // Saved history is refreshed as soon as an answer is stored, so reopening never shows stale data.
    onFinish: ({ message }) => {
      void queryClient.invalidateQueries({ queryKey: ["assistant", "messages", threadId] });
      void queryClient.invalidateQueries({ queryKey: ["assistant", "threads"] });
      // An approved action changed records: refresh what's on screen (e.g. the estimate beside a bid chat).
      const acted = message.parts.some((p) => p.type.startsWith("tool-") && (p as { state?: string }).state === "output-available" && /"(changed|created)":true/.test(JSON.stringify((p as { output?: unknown }).output ?? {})));
      if (acted) void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "assistant" });
      for (const p of message.parts) {
        if (!p.type.startsWith("tool-")) continue;
        const part = p as { type: string; state?: string; output?: unknown };
        if (part.state !== "output-available") continue;
        const toolName = part.type.replace(/^tool-/, "");
        if (isWorkspaceCloseOutput(toolName, part.output)) {
          onCloseWorkspace?.();
          continue;
        }
        const rec = extractWorkspaceRecordFromToolOutput(toolName, part.output);
        if (rec) onOpenWorkspace?.(rec);
      }
    },
  });
  const [input, setInput] = useState("");
  const appendDictation = useCallback(
    (text: string) => setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)),
    [],
  );
  const dictation = useDictation(appendDictation);
  const busy = chat.status === "submitted" || chat.status === "streaming";
  const sentAuto = useRef(false);

  // A prompt handed over from another screen is sent once, then never again.
  useEffect(() => {
    const text = autoSend?.trim();
    if (!text || sentAuto.current || (initialMessages?.length ?? 0) > 0) return;
    sentAuto.current = true;
    void chat.sendMessage({ text });
  }, [autoSend, initialMessages, chat]);

  const send = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    chat.clearError();
    setInput("");
    void chat.sendMessage({ text: value });
  };

  return (
    <div className="os-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--os-border)] bg-[var(--os-card)]">
      <div className="flex items-center gap-2 border-b border-[var(--os-border)] px-4 py-2.5 sm:px-6">
        <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <DraftingCompassIcon className="size-4" />
        </span>
        <p className="text-sm font-medium text-foreground">DPG Intelligence</p>
        {contextLabel ? (
          <span className="rounded-full border border-[var(--os-accent,var(--accent))]/40 bg-accent/10 px-2 py-0.5 text-[11px] text-foreground">
            About {contextLabel}
          </span>
        ) : null}
        <p className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5" /> Reads only what you can see
        </p>
      </div>

      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6">
          {(chat.messages?.length ?? 0) === 0 ? (
            <ConversationEmptyState
              icon={<span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><DraftingCompassIcon className="size-6" /></span>}
              title="What would you like to know?"
              description="Ask about the pipeline, a customer, a job, materials still needed, money owed, or what the team should chase today."
            >
              <div className="flex flex-col items-center gap-4">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><DraftingCompassIcon className="size-6" /></span>
                <div>
                  <h3 className="font-display text-xl text-foreground">What would you like to know?</h3>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">Answers come from DPG records your account can see. Changes always wait for your approval.</p>
                </div>
                <div className="flex max-w-lg flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-1.5 text-xs text-foreground/90 transition-colors hover:border-accent">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </ConversationEmptyState>
          ) : null}
          {(chat.messages ?? []).map((message, index, all) => (
            <MessageView
              key={message.id}
              message={message}
              onApprove={chat.addToolApprovalResponse}
              onRetry={!busy && index === all.length - 1 && message.role === "assistant" ? () => void chat.regenerate() : undefined}
            />
          ))}
          {chat.status === "submitted" ? <WaitingRow /> : null}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {chat.error ? (
        <p className="mx-auto w-full max-w-3xl px-4 pb-1 text-sm text-destructive sm:px-6">
          {readError(chat.error)}{" "}
          <button type="button" className="underline" onClick={() => void chat.regenerate()}>Try again</button>
        </p>
      ) : null}

      <AssistantVoice
        threadId={threadId}
        openWorkspace={openWorkspace ?? null}
        onOpenWorkspace={onOpenWorkspace}
        onCloseWorkspace={onCloseWorkspace}
      />

      <PromptInput
        className="mx-auto w-full max-w-3xl border-t border-[var(--os-border)] px-3 pt-3 pb-3 sm:px-5"
        onSubmit={(message) => send(message.text)}
      >
        <PromptInputTextarea
          value={input}
          onChange={(event) => setInput(event.currentTarget.value)}
          placeholder={contextLabel ? `Ask about ${contextLabel}…` : "Ask DPG Intelligence…"}
        />
        <PromptInputFooter>
          <PromptInputTools>
            <Button
              type="button"
              size="sm"
              variant={dictation.state === "recording" ? "destructive" : "ghost"}
              className="gap-1.5"
              disabled={dictation.state === "transcribing"}
              onClick={dictation.toggle}
              aria-label={dictation.state === "recording" ? "Stop dictation" : "Dictate a message"}
            >
              {dictation.state === "transcribing" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : dictation.state === "recording" ? (
                <Square className="size-3.5" />
              ) : (
                <Mic className="size-4" />
              )}
              <span className="text-xs">
                {dictation.state === "recording" ? "Stop" : dictation.state === "transcribing" ? "Writing…" : "Dictate"}
              </span>
            </Button>
            {dictation.error ? (
              <span className="text-[11px] text-destructive">{dictation.error}</span>
            ) : null}
            <span className="hidden text-[11px] text-muted-foreground sm:inline">
              Answers come only from records you can access.
            </span>
          </PromptInputTools>
          <PromptInputSubmit status={chat.status} onStop={() => void chat.stop()} />
        </PromptInputFooter>
      </PromptInput>
    </div>
  );
}

const SUGGESTIONS = [
  "What needs my attention today?",
  "Which proposals are ready for a PDF?",
  "What's still owed to us?",
  "Draft a follow-up for my quietest proposal",
];

function MessageView({
  message,
  onApprove,
  onRetry,
}: {
  message: UIMessage;
  onApprove: ChatAddToolApproveResponseFunction;
  onRetry?: (() => void) | undefined;
}) {
  const [copied, setCopied] = useState(false);
  const text = (message.parts ?? []).filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("\n\n");
  const isUser = message.role === "user";
  const parts = message.parts ?? [];
  return (
    <Message from={isUser ? "user" : "assistant"}>
      <MessageContent
        className={isUser ? "rounded-2xl rounded-br-md border border-accent/30 !bg-accent/15 px-4 py-2.5 !text-foreground" : "gap-3 text-[15px] leading-relaxed"}
      >
        {parts.map((part, index) => (
          <PartView key={`${message.id}-${index}`} part={part} onApprove={onApprove} />
        ))}
      </MessageContent>
      {!isUser && text ? (
        <div className="flex gap-1 text-muted-foreground">
          <button type="button" aria-label="Copy answer" className="rounded p-1 hover:text-foreground" onClick={() => { void navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </button>
          {onRetry ? (
            <button type="button" aria-label="Regenerate answer" className="rounded p-1 hover:text-foreground" onClick={onRetry}>
              <RotateCcw className="size-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}
    </Message>
  );
}

function PartView({
  part,
  onApprove,
}: {
  part: UIMessage["parts"][number];
  onApprove: ChatAddToolApproveResponseFunction;
}) {
  const type = String((part as { type?: unknown }).type ?? "");

  if (type === "text") {
    const text = (part as { text?: string }).text ?? "";
    return text ? <MessageResponse>{text}</MessageResponse> : null;
  }

  if (type === "reasoning") {
    const text = (part as { text?: string }).text ?? "";
    return text ? <ReasoningView text={text} /> : null;
  }

  if (
    type === "step-start" ||
    type === "tool-approval-request" ||
    type === "tool-approval-response"
  ) {
    return null;
  }

  if (type === "dynamic-tool" || type.startsWith("tool-")) {
    return <ToolView part={part as unknown as ToolPartLike} onApprove={onApprove} />;
  }

  return null;
}

type ToolPartLike = {
  type: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  toolName?: string;
  approval?: { id: string; approved?: boolean };
};

function ToolView({
  part,
  onApprove,
}: {
  part: ToolPartLike;
  onApprove: ChatAddToolApproveResponseFunction;
}) {
  const name = part.type === "dynamic-tool" ? (part.toolName ?? "") : part.type.replace(/^tool-/, "");
  const headerProps = {
    title: toolLabel(name),
    type: part.type,
    state: part.state ?? "input-streaming",
    ...(part.type === "dynamic-tool" ? { toolName: part.toolName } : {}),
  } as unknown as ToolHeaderProps;
  const awaiting = part.state === "approval-requested" ? part.approval : undefined;

  return (
    <Tool defaultOpen={false} className="my-1">
      <ToolHeader {...headerProps} />
      <ToolContent>
        {part.input !== undefined ? <ToolInput input={part.input as never} /> : null}
        <ToolOutput output={part.output as never} errorText={part.errorText} />
      </ToolContent>
        {awaiting?.id ? (
          <div className="m-3 mt-0 rounded-lg border border-accent/50 bg-accent/10 p-3">
            <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <ShieldCheck className="size-4 text-accent" /> Needs your approval
            </p>
            <ActionPreview tool={name} input={part.input} />
            <p className="mt-1 text-xs text-muted-foreground">Tap the card header to see the details. Nothing is saved until you approve, and the server re-checks your permissions. Approvals work once and expire after 15 minutes.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onApprove({ id: awaiting.id, approved: true })}>
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onApprove({ id: awaiting.id, approved: false })}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
    </Tool>
  );
}

function ReasoningView({ text }: { text: string }) {
  return (
    <Collapsible className="group my-1 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)]">
      <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-muted-foreground">
        <BrainIcon className="size-3.5" />
        Thinking
        <ChevronDownIcon className="ml-auto size-3.5 transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="px-3 pb-3 text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
        {text}
      </CollapsibleContent>
    </Collapsible>
  );
}

function WaitingRow() {
  return (
    <Message from="assistant">
      <MessageContent>
        <Shimmer as="span" className="text-sm text-muted-foreground" duration={1.8}>
          Reading your records…
        </Shimmer>
      </MessageContent>
    </Message>
  );
}

function readError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return "The assistant could not answer. Please try again.";
}
