import { useQuery } from "@tanstack/react-query";
import { AgentCoach } from "@/components/os/agent-coach";
import { requestCenter } from "@/components/os/agent-center";
import type { AgentCenterSnapshot } from "@/lib/agent-core/agent-center-contract";
import { useOsSession } from "@/lib/os-session";
import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRight, Plus } from "lucide-react";

import { OsCard, OsPageHeader } from "@/components/os/os-ui";
import { AssistantRail } from "@/components/os/assistant-rail";
import { useCreateAssistantThread } from "@/lib/assistant/conversations";

const EXAMPLES = [
  "What needs my attention today?",
  "Which proposals have gone quiet?",
  "What's still owed to us?",
  "Who hasn't been followed up with?",
  "What materials does the active job still need?",
  "What should the team chase today?",
];

export const Route = createFileRoute("/_authenticated/os/ask")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Ask DPG · DPG OS" },
      {
        name: "description",
        content: "Ask DPG about pipeline, projects, materials, money and follow-ups.",
      },
    ],
    links: [],
  }),
  component: OsAskRoute,
});

/**
 * `/os/ask` is the parent route of `/os/ask/$threadId`, so this component renders
 * the landing UI for the index match and hands the matched thread to `<Outlet />`.
 */
function OsAskRoute() {
  const hasThreadMatch = useRouterState({
    select: (state) => {
      const last = state.matches[state.matches.length - 1];
      return !!last && last.pathname !== "/os/ask";
    },
  });

  if (hasThreadMatch) return <Outlet />;
  return <AssistantLanding />;
}

function AssistantLanding() {
  const navigate = useNavigate();
  const create = useCreateAssistantThread();
  const {data:employee}=useOsSession();
  const center=useQuery({queryKey:["agent-center",employee?.userId],enabled:!!employee,queryFn:()=>requestCenter<AgentCenterSnapshot>(),retry:false,refetchInterval:30000});

  const start = (text?: string) => {
    if (create.isPending) return;
    create.mutate(
      { title: "New conversation" },
      {
        onSuccess: (thread) =>
          navigate({
            to: "/os/ask/$threadId",
            params: { threadId: thread.id },
            search: { ask: text ?? "" },
          }),
      },
    );
  };

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      <AssistantRail className="max-h-64 lg:sticky lg:top-24 lg:h-[calc(100dvh-11rem)] lg:max-h-none" />

      <div className="min-w-0 flex-1 space-y-5">
        <OsPageHeader
          eyebrow="Assistant"
          title="Ask DPG"
          subtitle="Learn your workspace or ask your connected personal agent. Company-wide answering is not enabled."
        />

        {center.isSuccess?<AgentCoach data={center.data} inbox/>:center.isLoading?<p>Checking agent access…</p>:<p>Check enrollment in <a className="underline" href="/os/agents">Agent Center</a>.</p>}
        <details><summary className="cursor-pointer text-sm">Legacy chat · separate model service required</summary>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <OsCard className="p-6">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground">
              START A CONVERSATION
            </p>
            <h2 className="mt-2 font-display text-[22px] leading-[1.2] text-foreground">
              Ask in plain words
            </h2>
            <p className="mt-2 max-w-md text-[13px] leading-[1.6] text-muted-foreground">
              Pick an example below or start from a blank page. Answers come only from records your
              account can access.
            </p>
            <button
              type="button"
              disabled={create.isPending}
              onClick={() => start()}
              className="mt-5 inline-flex items-center gap-2 rounded-md border border-[var(--os-border)] bg-[var(--os-surface)] px-4 py-2.5 text-[13px] font-semibold text-foreground transition-colors hover:border-[var(--os-accent)] disabled:opacity-60"
            >
              <Plus className="size-4" />
              New conversation
            </button>
          </OsCard>

          <OsCard className="p-6">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground">
              PEOPLE ASK THINGS LIKE
            </p>
            <div className="mt-4 grid gap-2.5">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={create.isPending}
                  onClick={() => start(example)}
                  className="group flex items-center justify-between gap-3 rounded-md border border-[var(--os-border)] bg-[var(--os-surface)] px-4 py-3 text-left text-[13px] text-foreground/90 transition-colors hover:border-[var(--os-accent)] disabled:opacity-60"
                >
                  {example}
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </OsCard>
        </div>
        </details>
      </div>
    </div>
  );
}