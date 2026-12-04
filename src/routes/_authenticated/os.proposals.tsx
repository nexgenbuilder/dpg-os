import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";

import { OsCard, OsPageHeader, OsPill } from "@/components/os/os-ui";
import { EDIT_ROLES, hasAny, PRICE_ROLES } from "@/components/os/home-snapshot";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { VERSION_STATUS_LABELS } from "@/lib/estimating/types";
import { StartBidButton } from "@/components/os/start-bid-button";
import { OsButton, OsDialog, OsInput } from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/proposals")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Proposal Studio · DPG OS" }, { name: "description", content: "Track DPG estimates, saved AI bids, proposals and awarded work." }, { property: "og:title", content: "Proposal Studio · DPG OS" }, { property: "og:description", content: "Track DPG estimates, saved AI bids, proposals and awarded work." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }],
  }),
  component: ProposalsIndex,
});

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);

const TABS = [
  { key: "estimates", label: "Estimates", statuses: ["DRAFT", "IN_REVIEW"], next: "Finish pricing and send for review" },
  { key: "proposals", label: "Proposals", statuses: ["APPROVED", "SENT"], next: "Generate PDF and follow up" },
  { key: "won", label: "Accepted / Awarded", statuses: ["ACCEPTED"], next: "Award to a project" },
  { key: "all", label: "All", statuses: [] as string[], next: "" },
] as const;

const NEXT: Record<string, string> = {
  DRAFT: "Finish pricing",
  IN_REVIEW: "Needs approval",
  APPROVED: "Generate PDF & send",
  SENT: "Waiting on customer",
  ACCEPTED: "Award to project",
  SUPERSEDED: "Replaced by newer version",
  REJECTED: "Closed",
};

function ProposalsIndex() {
  const { data: session } = useOsSession();
  const canEdit = hasAny(session?.roles, EDIT_ROLES);
  const showPrice = hasAny(session?.roles, PRICE_ROLES);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("estimates");
  const [newBid, setNewBid] = useState(false);
  const [bidName, setBidName] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["proposal-index"],
    queryFn: async () => {
      const [versions, docs] = await Promise.all([
        supabase
          .from("estimate_versions")
          .select("id, version_number, status, selling_price, updated_at, estimate:estimate_id(id, name, estimate_code)")
          .order("updated_at", { ascending: false })
          .limit(300),
        supabase.from("proposal_documents").select("version_id"),
      ]);
      if (versions.error) throw versions.error;
      const counts = new Map<string, number>();
      for (const d of docs.data ?? []) counts.set(d.version_id, (counts.get(d.version_id) ?? 0) + 1);
      return (versions.data ?? []).map((v) => ({ ...v, pdfs: counts.get(v.id) ?? 0 }));
    },
  });
  const active = TABS.find((t) => t.key === tab) ?? TABS[0];
  const rows = useMemo(
    () => (data ?? []).filter((r) => active.statuses.length === 0 || (active.statuses as readonly string[]).includes(r.status)),
    [data, active],
  );
  const countFor = (s: readonly string[]) => (data ?? []).filter((r) => s.length === 0 || s.includes(r.status)).length;

  return (
    <div className="space-y-5">
      <OsPageHeader
        eyebrow="Estimates → Proposals → Projects"
        title="Proposal Studio"
        subtitle="Track every estimate as it becomes a customer proposal and then an awarded project."
        actions={canEdit ? <OsButton onClick={() => setNewBid(true)}>Start bid with AI</OsButton> : undefined}
      />
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Stage" className="flex gap-1 overflow-x-auto rounded-lg border border-[var(--os-border)] p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === t.key ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label} <span className="tabular-nums opacity-70">{countFor(t.statuses)}</span>
            </button>
          ))}
        </div>
        {canEdit ? (
          <Link
            to="/os/estimating"
            className="ml-auto inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-accent-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden /> New estimate
          </Link>
        ) : (
          <span className="ml-auto text-xs text-muted-foreground">View only for your role</span>
        )}
      </div>
      <OsCard className="p-0">
        {isLoading ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : null}
        {error ? <p className="p-4 text-sm text-destructive">{(error as Error).message}</p> : null}
        {!isLoading && rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">Nothing in this stage right now.</p>
        ) : null}
        <ul className="divide-y divide-[var(--os-border)]">
          {rows.map((r) => {
            const est = r.estimate as { id?: string; name?: string; estimate_code?: string } | null;
            const isEstimate = r.status === "DRAFT" || r.status === "IN_REVIEW";
            const inner = (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{est?.name ?? "Untitled estimate"}</p>
                  <p className="text-xs text-muted-foreground">
                    {est?.estimate_code} · v{r.version_number} · {NEXT[r.status] ?? ""}
                  </p>
                </div>
                <OsPill
                  label={VERSION_STATUS_LABELS[r.status as keyof typeof VERSION_STATUS_LABELS] ?? r.status}
                  tone={["APPROVED", "SENT", "ACCEPTED"].includes(r.status) ? "good" : "muted"}
                />
                {showPrice ? (
                  <span className="w-24 text-right text-sm tabular-nums text-foreground">{money(Number(r.selling_price))}</span>
                ) : null}
                <span className="hidden w-14 text-right text-xs text-muted-foreground sm:inline">
                  {r.pdfs} PDF{r.pdfs === 1 ? "" : "s"}
                </span>
                <span className="text-xs font-medium text-accent">Open →</span>
              </>
            );
            const cls = "flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--os-surface)]";
            return (
              <li key={r.id}>
                {isEstimate && canEdit && est?.id ? (
                  <Link to="/os/estimating/$id" params={{ id: est.id }} className={cls}>{inner}</Link>
                ) : (
                  <Link to="/os/proposal/$versionId" params={{ versionId: r.id }} className={cls}>{inner}</Link>
                )}
              </li>
            );
          })}
        </ul>
      </OsCard>
      {newBid ? <OsDialog title="Start an AI bid" onClose={() => setNewBid(false)}>
        <OsInput label="Bid name" value={bidName} onChange={(event) => setBidName(event.target.value)} placeholder="Project or customer name" maxLength={180} />
        <div className="mt-4 flex flex-wrap justify-end gap-2"><OsButton variant="ghost" onClick={() => setNewBid(false)}>Cancel</OsButton>{bidName.trim() ? <StartBidButton input={{ name: bidName }} label="Create draft & start" /> : null}</div>
      </OsDialog> : null}
    </div>
  );
}
