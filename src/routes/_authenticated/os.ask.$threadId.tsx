import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";

import { AssistantChat } from "@/components/os/assistant-chat";
import { AssistantRail } from "@/components/os/assistant-rail";
import {
  assistantMessagesQueryOptions,
  assistantThreadQueryOptions,
} from "@/lib/assistant/conversations";

export const Route = createFileRoute("/_authenticated/os/ask/$threadId")({
  validateSearch: (search): { ask: string } => {
    const raw = (search as { ask?: unknown })?.ask;
    return { ask: typeof raw === "string" ? raw.slice(0, 500) : "" };
  },
  loader: async ({ context, params }) => {
    const thread = await context.queryClient.ensureQueryData(
      assistantThreadQueryOptions(params.threadId),
    );
    if (!thread) throw redirect({ to: "/os/ask" });
    await context.queryClient.ensureQueryData(assistantMessagesQueryOptions(params.threadId));
  },
  head: () => ({
    meta: [
      { title: "DPG Intelligence · DPG OS" },
      {
        name: "description",
        content: "Ask DPG Intelligence about pipeline, customers, projects, materials and money.",
      },
    ],
  }),
  component: AssistantThreadPage,
});

function AssistantThreadPage() {
  const { threadId } = Route.useParams();
  const { ask } = Route.useSearch();
  const thread = useSuspenseQuery(assistantThreadQueryOptions(threadId));
  const messages = useSuspenseQuery(assistantMessagesQueryOptions(threadId));
  const contextType = thread.data?.context_type;

  return (
    <div className="flex min-h-0 flex-col gap-4 lg:flex-row">
      <AssistantRail
        activeThreadId={threadId}
        className="max-h-64 lg:sticky lg:top-24 lg:h-[calc(100dvh-11rem)] lg:max-h-none"
      />
      <div className="flex h-[calc(100dvh-16rem)] min-h-[26rem] flex-col lg:h-[calc(100dvh-11rem)] lg:min-h-0">
        <AssistantChat
          key={threadId}
          threadId={threadId}
          initialMessages={messages.data}
          autoSend={ask || null}
          contextLabel={contextType ? `this ${String(contextType).toLowerCase()}` : null}
        />
      </div>
    </div>
  );
}
