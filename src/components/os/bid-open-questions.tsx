import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HelpCircle } from "lucide-react";

import { OsCard } from "@/components/os/os-ui";
import { OsButton, OsInput, OsTextarea } from "@/components/os/os-form";
import { supabase } from "@/integrations/supabase/client";

type Question = {
  id: string;
  question: string;
  answer: string | null;
  status: string;
  blocks_pricing: boolean;
  source: string;
  scope_id: string | null;
};

/** Questions that must be answered before a bid is priced or sent. Shared by everyone on the bid. */
export function BidOpenQuestions({ versionId, canWrite, scopeNames }: { versionId: string; canWrite: boolean; scopeNames: Map<string, string> }) {
  const qc = useQueryClient();
  const key = ["bid-open-questions", versionId];
  const { data = [] } = useQuery({
    queryKey: key,
    refetchInterval: 15_000,
    queryFn: async (): Promise<Question[]> => {
      const { data, error } = await supabase
        .from("estimate_open_questions")
        .select("id, question, answer, status, blocks_pricing, source, scope_id")
        .eq("version_id", versionId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const [draft, setDraft] = useState("");
  const [blocks, setBlocks] = useState(false);
  const [answering, setAnswering] = useState<Record<string, string>>({});
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("estimate_open_questions").insert({ version_id: versionId, question: draft.trim(), blocks_pricing: blocks });
      if (error) throw error;
    },
    onSuccess: () => { setDraft(""); setBlocks(false); void refresh(); },
  });
  const update = useMutation({
    mutationFn: async ({ id, status, answer }: { id: string; status: string; answer?: string }) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("estimate_open_questions")
        .update({ status, answer: answer ?? null, answered_by: status === "OPEN" ? null : u.user?.id ?? null, answered_at: status === "OPEN" ? null : new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void refresh(),
  });

  const open = data.filter((q) => q.status === "OPEN");
  const closed = data.filter((q) => q.status !== "OPEN");
  const blocking = open.filter((q) => q.blocks_pricing).length;

  return (
    <OsCard className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><HelpCircle className="size-4 text-accent" /> Open questions</h2>
        <p className="text-xs text-muted-foreground">
          {open.length} open{blocking ? ` · ${blocking} blocking pricing` : ""} · {closed.length} resolved
        </p>
      </div>
      {open.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No open questions on this version.</p> : null}
      <ul className="mt-3 space-y-2">
        {open.map((q) => (
          <li key={q.id} className="rounded-lg border border-[var(--os-border)] p-3 text-sm">
            <p className="font-medium">{q.question}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {q.blocks_pricing ? <span className="text-destructive">Blocks pricing · </span> : null}
              {q.scope_id && scopeNames.get(q.scope_id) ? `${scopeNames.get(q.scope_id)} · ` : ""}
              {q.source === "AI" ? "Raised by Ask DPG" : "Added by the team"}
            </p>
            {canWrite ? (
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <OsInput aria-label="Answer" placeholder="Answer" value={answering[q.id] ?? ""} onChange={(e) => setAnswering((s) => ({ ...s, [q.id]: e.target.value }))} />
                <div className="flex gap-2">
                  <OsButton disabled={!answering[q.id]?.trim() || update.isPending} onClick={() => update.mutate({ id: q.id, status: "ANSWERED", answer: answering[q.id]!.trim() })}>Answer</OsButton>
                  <OsButton variant="ghost" disabled={update.isPending} onClick={() => update.mutate({ id: q.id, status: "DISMISSED" })}>Dismiss</OsButton>
                </div>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {closed.length ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-muted-foreground">Resolved ({closed.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {closed.map((q) => (
              <li key={q.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-[var(--os-border)] p-2">
                <span>
                  {q.question}
                  <span className="block text-xs text-muted-foreground">{q.status === "ANSWERED" ? `Answer: ${q.answer}` : "Dismissed"}</span>
                </span>
                {canWrite ? <OsButton variant="ghost" onClick={() => update.mutate({ id: q.id, status: "OPEN" })}>Reopen</OsButton> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {canWrite ? (
        <div className="mt-4 space-y-2">
          <OsTextarea aria-label="New question" rows={2} placeholder="What do we still need to know? (e.g. confirm gas line location)" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={blocks} onChange={(e) => setBlocks(e.target.checked)} /> Blocks pricing
            </label>
            <OsButton disabled={!draft.trim() || add.isPending} onClick={() => add.mutate()}>Add question</OsButton>
          </div>
          {add.error || update.error ? <p role="alert" className="text-sm text-destructive">{((add.error || update.error) as Error).message}</p> : null}
        </div>
      ) : null}
    </OsCard>
  );
}
