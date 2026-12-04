import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { OsCard, OsPageHeader, OsPill, shortDate } from "@/components/os/os-ui";
import { hasAny, PRICE_ROLES } from "@/components/os/home-snapshot";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";

export const Route = createFileRoute("/_authenticated/os/approvals")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Approvals · DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: Approvals,
});

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n || 0);

function Approvals() {
  const { data: session } = useOsSession();
  const showPrice = hasAny(session?.roles, PRICE_ROLES);
  const { data, isLoading, error } = useQuery({
    queryKey: ["approvals-center"],
    queryFn: async () => {
      const [versions, cos, ai] = await Promise.all([
        supabase
          .from("estimate_versions")
          .select("id, version_number, selling_price, updated_at, estimate:estimate_id(name)")
          .eq("status", "IN_REVIEW")
          .order("updated_at", { ascending: false }),
        supabase
          .from("change_orders")
          .select("id, code, description, amount, status, project_id, created_at, project:project_id(name)")
          .in("status", ["DRAFT", "SENT"])
          .order("created_at", { ascending: false }),
        supabase
          .from("ai_actions")
          .select("id, action_type, prompt, status, result, created_at")
          .order("created_at", { ascending: false })
          .limit(15),
      ]);
      for (const r of [versions, cos, ai]) if (r.error) throw r.error;
      return { versions: versions.data ?? [], cos: cos.data ?? [], ai: ai.data ?? [] };
    },
  });

  return (
    <div className="space-y-5">
      <OsPageHeader
        eyebrow="Decisions"
        title="Approvals"
        subtitle="Everything waiting on a decision. Opening an item takes you to the screen where it is approved, so the usual permission and lock checks apply."
      />
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {error ? <p className="text-sm text-destructive">{(error as Error).message}</p> : null}

      <Section title="Estimates in internal review" empty="No estimates waiting for review." count={data?.versions.length}>
        {data?.versions.map((v) => (
          <Row key={v.id}>
            <Link to="/os/proposal/$versionId" params={{ versionId: v.id }} className="flex flex-1 items-center gap-3">
              <span className="flex-1 truncate text-sm text-foreground">
                {(v.estimate as { name?: string } | null)?.name ?? "Estimate"} · v{v.version_number}
              </span>
              {showPrice ? <span className="text-sm tabular-nums">{money(Number(v.selling_price))}</span> : null}
              <span className="text-xs font-medium text-accent">Review →</span>
            </Link>
          </Row>
        ))}
      </Section>

      <Section title="Change orders not yet approved" empty="No pending change orders." count={data?.cos.length}>
        {data?.cos.map((c) => (
          <Row key={c.id}>
            <Link to="/os/projects/$id" params={{ id: c.project_id }} className="flex flex-1 items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                {c.code} · {(c.project as { name?: string } | null)?.name ?? "Project"}
                <span className="block truncate text-xs text-muted-foreground">{c.description}</span>
              </span>
              <OsPill label={c.status.toLowerCase()} tone="muted" />
              {showPrice ? <span className="text-sm tabular-nums">{money(Number(c.amount))}</span> : null}
              <span className="text-xs font-medium text-accent">Open →</span>
            </Link>
          </Row>
        ))}
      </Section>

      <Section title="Recent Ask DPG actions you approved" empty="No assistant actions yet." count={data?.ai.length}>
        {data?.ai.map((a) => (
          <Row key={a.id}>
            <span className="min-w-0 flex-1 truncate text-sm text-foreground">
              {a.prompt}
              <span className="block truncate text-xs text-muted-foreground">{a.result}</span>
            </span>
            <OsPill label={a.status.toLowerCase()} tone={a.status === "EXECUTED" ? "good" : "muted"} />
            <span className="text-xs text-muted-foreground">{shortDate(a.created_at)}</span>
          </Row>
        ))}
      </Section>
    </div>
  );
}

function Section({ title, empty, count, children }: { title: string; empty: string; count?: number | undefined; children: React.ReactNode }) {
  return (
    <OsCard className="p-0">
      <h2 className="border-b border-[var(--os-border)] px-4 py-3 text-sm font-semibold text-foreground">
        {title} <span className="text-muted-foreground">{count ?? 0}</span>
      </h2>
      {count === 0 ? <p className="px-4 py-4 text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y divide-[var(--os-border)]">{children}</ul>}
    </OsCard>
  );
}
function Row({ children }: { children: React.ReactNode }) {
  return <li className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--os-surface)]">{children}</li>;
}
