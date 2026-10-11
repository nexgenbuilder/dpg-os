import { useNavigate, createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { AssistantRail } from "@/components/os/assistant-rail";
import { Button } from "@/components/ui/button";
import { OsCard, OsPageHeader, OsSectionTitle } from "@/components/os/os-ui";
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
  head: () => ({
    meta: [
      { title: "DPG Intelligence · DPG OS" },
      {
        name: "description",
        content: "Ask DPG Intelligence about pipeline, customers, projects, materials and money.",
      },
    ],
  }),
  component: AskPage,
});

function AskPage() {
  const navigate = useNavigate();
  const create = useCreateAssistantThread();

  const start = (prompt = "") =>
    create.mutate(
      {},
      {
        onSuccess: (thread) =>
          navigate({
            to: "/os/ask/$threadId",
            params: { threadId: thread.id },
            search: { ask: prompt },
          }),
      },
    );

  return (
    <>
      <OsPageHeader
        eyebrow="Assistant"
        title="DPG Intelligence"
        subtitle="Ask about the pipeline, a customer, a job, materials still needed, money owed, or what the team should chase today. Every conversation is saved to your account."
      />
      <div className="flex flex-col gap-4 lg:flex-row">
        <AssistantRail className="max-h-64 lg:sticky lg:top-24 lg:h-[calc(100dvh-11rem)] lg:max-h-none" />
        <div className="min-w-0 flex-1 space-y-4">
          <OsCard>
            <OsSectionTitle>Start a conversation</OsSectionTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick an example below or start from a blank page. Answers come only from records your
              account can access.
            </p>
            <Button className="mt-4 gap-2" onClick={() => start()} disabled={create.isPending}>
              <Plus className="size-4" />
              New conversation
            </Button>
          </OsCard>
          <OsCard>
            <OsSectionTitle>People ask things like</OsSectionTitle>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => start(example)}
                  disabled={create.isPending}
                  className="rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-60"
                >
                  {example}
                </button>
              ))}
            </div>
          </OsCard>
        </div>
      </div>
    </>
  );
}
