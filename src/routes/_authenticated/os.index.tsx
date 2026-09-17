import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Sparkles } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { ROLE_LABELS } from "@/lib/os-nav";
import { money, OsBar, OsCard, OsMetric, OsPageHeader, OsSectionTitle } from "@/components/os/os-ui";
import { RoleWorkspace } from "@/components/os/role-workspaces";

export const Route = createFileRoute("/_authenticated/os/")({
  head: () => ({
    meta: [
      { title: "Command Center — DPG OS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CommandCenter,
});

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function useCommandCenter() {
  return useQuery({
    queryKey: ["os-command-center"],
    queryFn: async () => {
      const [opps, projects, invoices, payments, items, tasks, summaries, activities] = await Promise.all([
        supabase.from("opportunities").select("id, name, stage, estimated_value, proposal_sent_at, lead_source, won_at"),
        supabase.from("projects").select("id, name, project_code, status, progress, contract_value, current_phase"),
        supabase.from("invoices").select("id, invoice_number, total, status, due_date"),
        supabase.from("payments").select("amount, payment_date"),
        supabase.from("inventory_items").select("name, sku, unit, average_unit_cost, quantity_on_hand, quantity_allocated, reorder_threshold"),
        supabase.from("tasks").select("id, title, status, due_at, priority").eq("status", "OPEN"),
        supabase.from("ai_summaries").select("summary, related_type").order("created_at", { ascending: false }).limit(4),
        supabase.from("activities").select("title, body, created_at").order("created_at", { ascending: false }).limit(6),
      ]);

      const opportunities = opps.data ?? [];
      const openStages = ["QUALIFIED", "SITE_VISIT", "DESIGN_SCOPE", "ESTIMATE", "PROPOSAL", "NEGOTIATION"];
      const pipeline = opportunities.filter((o) => openStages.includes(o.stage));
      const activePipeline = pipeline.reduce((sum, o) => sum + Number(o.estimated_value), 0);

      const monthStart = new Date();
      monthStart.setDate(1);
      const wonThisMonth = opportunities
        .filter((o) => o.won_at && new Date(o.won_at) >= monthStart)
        .reduce((sum, o) => sum + Number(o.estimated_value), 0);

      const projectRows = projects.data ?? [];
      const activeProjects = projectRows.filter((p) => !["COMPLETE", "CANCELLED"].includes(p.status));
      const projectedRevenue = activeProjects.reduce((sum, p) => sum + Number(p.contract_value), 0);

      const invoiceRows = invoices.data ?? [];
      const collected = (payments.data ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
      const invoiced = invoiceRows
        .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
        .reduce((sum, i) => sum + Number(i.total), 0);
      const outstanding = Math.max(0, invoiced - collected);
      const overdue = invoiceRows.filter((i) => i.status === "OVERDUE");

      const itemRows = items.data ?? [];
      const inventoryValue = itemRows.reduce(
        (sum, i) => sum + Number(i.average_unit_cost) * Number(i.quantity_on_hand),
        0,
      );
      const shortages = itemRows.filter(
        (i) => Number(i.quantity_on_hand) - Number(i.quantity_allocated) < Number(i.reorder_threshold),
      );

      const stageTotals = openStages.map((stage) => ({
        stage,
        value: pipeline.filter((o) => o.stage === stage).reduce((s, o) => s + Number(o.estimated_value), 0),
        count: pipeline.filter((o) => o.stage === stage).length,
      }));

      const sourceTotals = Object.entries(
        opportunities.reduce<Record<string, number>>((acc, o) => {
          const key = o.lead_source ?? "Unknown";
          acc[key] = (acc[key] ?? 0) + Number(o.estimated_value);
          return acc;
        }, {}),
      )
        .map(([source, value]) => ({ source, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 5);

      const staleProposals = pipeline.filter(
        (o) =>
          o.stage === "PROPOSAL" &&
          o.proposal_sent_at &&
          Date.now() - new Date(o.proposal_sent_at).getTime() > 3 * 86_400_000,
      );

      const overdueTasks = (tasks.data ?? []).filter((t) => t.due_at && new Date(t.due_at) < new Date());

      return {
        activePipeline,
        wonThisMonth,
        activeProjects,
        projectedRevenue,
        outstanding,
        inventoryValue,
        stageTotals,
        sourceTotals,
        overdue,
        shortages,
        staleProposals,
        overdueTasks,
        summaries: summaries.data ?? [],
        activities: activities.data ?? [],
      };
    },
  });
}

function CommandCenter() {
  const { data: session } = useOsSession();
  const isOwner = session?.roles.includes("owner_admin") ?? false;

  if (session && !isOwner) return <RoleWorkspace role={session.primaryRole} />;
  return <OwnerCommandCenter />;
}

function OwnerCommandCenter() {
  const { data: session } = useOsSession();
  const { data, isLoading } = useCommandCenter();

  const firstName = session?.fullName?.split(" ")[0] ?? "there";

  return (
    <>
      <OsPageHeader
        eyebrow={session ? ROLE_LABELS[session.primaryRole] : "DPG OS"}
        title={`${greeting()}, ${firstName}.`}
        subtitle="Here's what's happening across DPG."
      />

      {isLoading || !data ? (
        <OsCard>
          <p className="text-sm text-muted-foreground">Loading your command center…</p>
        </OsCard>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <OsMetric label="Active pipeline" value={money(data.activePipeline)} accent />
            <OsMetric label="Won this month" value={money(data.wonThisMonth)} />
            <OsMetric label="Active projects" value={String(data.activeProjects.length)} />
            <OsMetric label="Projected revenue" value={money(data.projectedRevenue)} />
            <OsMetric label="Outstanding invoices" value={money(data.outstanding)} />
            <OsMetric label="Inventory value" value={money(data.inventoryValue)} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <OsCard className="lg:col-span-2">
              <OsSectionTitle>Pipeline by stage</OsSectionTitle>
              <ul className="space-y-3">
                {data.stageTotals.map((row) => (
                  <li key={row.stage}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-foreground">{row.stage.replace(/_/g, " ")}</span>
                      <span className="text-muted-foreground">
                        {row.count} · {money(row.value)}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <OsBar
                        value={row.value}
                        max={Math.max(...data.stageTotals.map((s) => s.value), 1)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </OsCard>

            <OsCard>
              <OsSectionTitle>Revenue by source</OsSectionTitle>
              <ul className="space-y-3">
                {data.sourceTotals.map((row) => (
                  <li key={row.source}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="truncate text-foreground">{row.source}</span>
                      <span className="text-muted-foreground">{money(row.value)}</span>
                    </div>
                    <div className="mt-1.5">
                      <OsBar value={row.value} max={Math.max(...data.sourceTotals.map((s) => s.value), 1)} />
                    </div>
                  </li>
                ))}
              </ul>
            </OsCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <OsCard>
              <OsSectionTitle>
                <span className="inline-flex items-center gap-2 text-accent">
                  <AlertTriangle className="h-3.5 w-3.5" /> Attention required
                </span>
              </OsSectionTitle>
              <ul className="space-y-3 text-sm">
                {data.staleProposals.slice(0, 3).map((o) => (
                  <li key={o.id} className="flex justify-between gap-3">
                    <span className="text-foreground">Proposal open — {o.name}</span>
                    <Link to="/os/opportunities" className="shrink-0 text-xs uppercase tracking-[0.14em] text-accent">
                      Review
                    </Link>
                  </li>
                ))}
                {data.shortages.slice(0, 3).map((i) => (
                  <li key={i.sku} className="flex justify-between gap-3">
                    <span className="text-foreground">
                      Material shortage — {i.name} (
                      {Number(i.quantity_on_hand) - Number(i.quantity_allocated)} {i.unit} available)
                    </span>
                    <Link to="/os/inventory" className="shrink-0 text-xs uppercase tracking-[0.14em] text-accent">
                      Order
                    </Link>
                  </li>
                ))}
                {data.overdue.map((i) => (
                  <li key={i.id} className="flex justify-between gap-3">
                    <span className="text-foreground">
                      Overdue invoice — {i.invoice_number} ({money(Number(i.total))})
                    </span>
                    <Link to="/os/financials" className="shrink-0 text-xs uppercase tracking-[0.14em] text-accent">
                      Chase
                    </Link>
                  </li>
                ))}
                {data.overdueTasks.slice(0, 3).map((t) => (
                  <li key={t.id} className="flex justify-between gap-3">
                    <span className="text-foreground">Overdue task — {t.title}</span>
                    <Link to="/os/tasks" className="shrink-0 text-xs uppercase tracking-[0.14em] text-accent">
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            </OsCard>

            <OsCard>
              <OsSectionTitle>
                <span className="inline-flex items-center gap-2 text-accent">
                  <Sparkles className="h-3.5 w-3.5" /> DPG intelligence
                </span>
              </OsSectionTitle>
              <ul className="space-y-3 text-sm text-foreground">
                {data.summaries.map((s, i) => (
                  <li key={i} className="border-l-2 border-accent/60 pl-3 text-muted-foreground">
                    <span className="block text-[10px] uppercase tracking-[0.16em] text-accent">
                      {s.related_type}
                    </span>
                    {s.summary}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted-foreground">
                Summaries are generated from live records. A live AI provider is connected in a later sprint.
              </p>
            </OsCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <OsCard>
              <OsSectionTitle>Project status</OsSectionTitle>
              <ul className="space-y-4">
                {data.activeProjects.map((p) => (
                  <li key={p.id}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-foreground">{p.name}</span>
                      <span className="text-muted-foreground">
                        {p.status.replace(/_/g, " ")} · {p.progress}%
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <OsBar value={p.progress} max={100} />
                    </div>
                  </li>
                ))}
              </ul>
            </OsCard>

            <OsCard>
              <OsSectionTitle>Recent activity</OsSectionTitle>
              <ul className="space-y-3 text-sm">
                {data.activities.map((a, i) => (
                  <li key={i}>
                    <p className="text-foreground">{a.title}</p>
                    {a.body ? <p className="text-xs text-muted-foreground">{a.body}</p> : null}
                  </li>
                ))}
              </ul>
            </OsCard>
          </div>
        </div>
      )}
    </>
  );
}
