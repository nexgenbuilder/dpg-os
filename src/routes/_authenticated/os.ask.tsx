import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Bot, Send } from "lucide-react";

import { OsCard, OsPageHeader, OsSectionTitle } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/ask")({
  head: () => ({ meta: [{ title: "Ask DPG — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: AskDpg,
});

const READ_EXAMPLES = [
  "What's our current pipeline?",
  "Which proposals need follow-up?",
  "Which projects have materials still to allocate?",
  "What materials does Smith Residence still need?",
  "How much business has ABC Custom Homes generated?",
  "Which invoices are overdue?",
];

const ACT_EXAMPLES = [
  "Create a follow-up task for Smith tomorrow.",
  "Assign this lead to Ricardo.",
  "Draft an email to John.",
  "Create an opportunity from this lead.",
  "Allocate 2,000 square feet of this paver to Smith Residence.",
];

function AskDpg() {
  const [question, setQuestion] = useState("");

  return (
    <>
      <OsPageHeader
        eyebrow="Assistant"
        title="Ask DPG"
        subtitle="Ask about the business, or ask it to do something — with your confirmation."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <OsCard className="lg:col-span-2">
          <div className="flex items-start gap-3 rounded-sm bg-[var(--os-surface)] p-4">
            <Bot className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <p className="text-sm text-muted-foreground">
              The assistant interface is wired to the DPG OS data model. Live answers switch on once
              the assistant is connected in a later sprint — until then it won't invent results.
            </p>
          </div>

          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about pipeline, projects, materials or money…"
              className="h-11 flex-1 rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled
              className="flex h-11 items-center gap-2 rounded-sm bg-accent px-4 text-xs font-bold uppercase tracking-[0.14em] text-accent-foreground disabled:opacity-50"
            >
              <Send className="h-4 w-4" /> Ask
            </button>
          </form>

          <p className="mt-3 text-xs text-muted-foreground">
            Anything that would change company data always shows a confirmation step first, and
            never works around a person's permissions.
          </p>
        </OsCard>

        <OsCard>
          <OsSectionTitle>Questions it will answer</OsSectionTitle>
          <ul className="space-y-2 text-sm text-foreground">
            {READ_EXAMPLES.map((q) => (
              <li key={q} className="border-l-2 border-accent/50 pl-3">
                {q}
              </li>
            ))}
          </ul>
          <OsSectionTitle>
            <span className="mt-6 block">Actions it will prepare</span>
          </OsSectionTitle>
          <ul className="space-y-2 text-sm text-foreground">
            {ACT_EXAMPLES.map((q) => (
              <li key={q} className="border-l-2 border-accent/50 pl-3">
                {q}
              </li>
            ))}
          </ul>
        </OsCard>
      </div>
    </>
  );
}
