import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import { OsSelect } from "@/components/os/os-form";
import { OsCard, OsPageHeader, OsPill } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { VERSION_STATUS_LABELS } from "@/lib/estimating/types";

export const Route = createFileRoute("/_authenticated/os/proposals")({
  head: () => ({
    meta: [{ title: "Proposal Studio · DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: ProposalsIndex,
});

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);

function ProposalsIndex() {
  const [status, setStatus] = useState("all");
  const { data, isLoading, error } = useQuery({
    queryKey: ["proposal-index"],
    queryFn: async () => {
      const [versions, docs] = await Promise.all([
        supabase
          .from("estimate_versions")
          .select("id, version_number, status, selling_price, created_at, estimate:estimate_id(id, name, estimate_code)")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase.from("proposal_documents").select("version_id"),
      ]);
      if (versions.error) throw versions.error;
      const counts = new Map<string, number>();
      for (const d of docs.data ?? []) counts.set(d.version_id, (counts.get(d.version_id) ?? 0) + 1);
      return (versions.data ?? []).map((v) => ({ ...v, pdfs: counts.get(v.id) ?? 0 }));
    },
  });
  const rows = useMemo(
    () => (data ?? []).filter((r) => status === "all" || r.status === status),
    [data, status],
  );

  return (
    <div className="space-y-5">
      <OsPageHeader
        eyebrow="Proposals"
        title="Proposal Studio"
        subtitle="Every estimate version that can become a customer proposal. Open one to edit wording, preview, approve and generate the branded PDF."
      />
      <OsCard className="p-0">
        <div className="flex items-center gap-2 border-b border-[var(--os-border)] p-3">
          <OsSelect aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-48">
            <option value="all">All statuses</option>
            {Object.entries(VERSION_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </OsSelect>
          <span className="ml-auto text-xs text-muted-foreground">{rows.length} versions</span>
        </div>
        {isLoading ? <p className="p-4 text-sm text-muted-foreground">Loading proposals…</p> : null}
        {error ? <p className="p-4 text-sm text-destructive">{(error as Error).message}</p> : null}
        {!isLoading && rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No proposal versions yet. Create an estimate first.</p>
        ) : null}
        <ul className="divide-y divide-[var(--os-border)]">
          {rows.map((r) => {
            const est = r.estimate as { name?: string; estimate_code?: string } | null;
            return (
              <li key={r.id}>
                <Link
                  to="/os/proposal/$versionId"
                  params={{ versionId: r.id }}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--os-surface)]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{est?.name ?? "Untitled estimate"}</p>
                    <p className="text-xs text-muted-foreground">{est?.estimate_code} · v{r.version_number}</p>
                  </div>
                  <OsPill label={VERSION_STATUS_LABELS[r.status as keyof typeof VERSION_STATUS_LABELS] ?? r.status} tone={["APPROVED","SENT","ACCEPTED"].includes(r.status) ? "good" : "muted"} />
                  <span className="w-24 text-right text-sm tabular-nums text-foreground">{money(Number(r.selling_price))}</span>
                  <span className="w-16 text-right text-xs text-muted-foreground">{r.pdfs} PDF{r.pdfs === 1 ? "" : "s"}</span>
                  <span className="text-xs font-medium text-accent">Open →</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </OsCard>
    </div>
  );
}
