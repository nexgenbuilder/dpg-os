import { useChat } from "@ai-sdk/react";
import type { ChatAddToolApproveResponseFunction, UIMessage } from "ai";
import { useQueryClient } from "@tanstack/react-query";
import { BrainIcon, ChevronDownIcon, DraftingCompassIcon, Loader2, Mic, Square } from "lucide-react";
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
import { useDictation } from "@/hooks/use-dictation";

import { AssistantVoice } from "./assistant-voice";

export function AssistantChat({
  threadId,
  initialMessages,
  contextLabel,
  autoSend,
}: {
  threadId: string;
  initialMessages: UIMessage[];
  contextLabel?: string | null;
  autoSend?: string | null;
}) {
  const transport = useMemo(() => createAssistantTransport(threadId), [threadId]);
  const queryClient = useQueryClient();
  const chat = useChat<UIMessage>({
    id: threadId,
    messages: initialMessages,
    transport,
    // Saved history is refreshed as soon as an answer is stored, so reopening never shows stale data.
    onFinish: () => {
      void queryClient.invalidateQueries({ queryKey: ["assistant", "messages", threadId] });
      void queryClient.invalidateQueries({ queryKey: ["assistant", "threads"] });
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
        <p className="ml-auto text-[11px] text-muted-foreground">Reads only what you can see</p>
      </div>

      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6">
          {(chat.messages?.length ?? 0) === 0 ? (
            <ConversationEmptyState
              title="What would you like to know?"
              description="Ask about the pipeline, a customer, a job, materials still needed, money owed, or what the team should chase today."
            />
          ) : null}
          {(chat.messages ?? []).map((message) => (
            <MessageView
              key={message.id}
              message={message}
              onApprove={chat.addToolApprovalResponse}
            />
          ))}
          {chat.status === "submitted" ? <WaitingRow /> : null}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {chat.error ? (
        <p className="mx-auto w-full max-w-3xl px-4 pb-1 text-sm text-destructive sm:px-6">
          {readError(chat.error)}
        </p>
      ) : null}

      <AssistantVoice threadId={threadId} />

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

function MessageView({
  message,
  onApprove,
}: {
  message: UIMessage;
  onApprove: ChatAddToolApproveResponseFunction;
}) {
  const isUser = message.role === "user";
  const parts = message.parts ?? [];
  return (
    <Message from={isUser ? "user" : "assistant"}>
      <MessageContent
        className={isUser ? "rounded-2xl bg-foreground px-4 py-2.5 text-background" : "gap-3"}
      >
        {parts.map((part, index) => (
          <PartView key={`${message.id}-${index}`} part={part} onApprove={onApprove} />
        ))}
      </MessageContent>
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
        {awaiting?.id ? (
          <div className="rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-3">
            <p className="text-sm text-foreground">
              This action needs your approval before anything is saved.
            </p>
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
      </ToolContent>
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
