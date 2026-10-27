import { calcProjectPortfolio } from "@/lib/estimating/calc";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChartNoAxesCombined,
  HardHat,
  Receipt,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { loadChangeOrderBudgetRows } from "@/lib/project-schema";
import {
  labelize,
  money,
  OsBar,
  OsCard,
  OsEmpty,
  OsMetric,
  OsPageHeader,
  OsSectionTitle,
} from "@/components/os/os-ui";
import heroImage from "@/assets/dpg-hero.jpg";
import { OsActionLink } from "@/components/os/os-actions";
import { OsActionButton } from "@/components/os/os-actions";
import { RoleWorkspace } from "@/components/os/role-workspaces";
import { HomeSnapshot } from "@/components/os/home-snapshot";
import { DailyBriefing } from "@/components/os/daily-briefing";

export const Route = createFileRoute("/_authenticated/os/")({
  head: () => ({
    meta: [{ title: "Home — DPG OS" }, { name: "robots", content: "noindex" }],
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
      const [opps, projects, invoices, payments, tasks, summaries, activities, changeOrders] =
        await Promise.all([
          supabase
            .from("opportunities")
            .select("id, name, stage, estimated_value, proposal_sent_at, lead_source, won_at"),
          supabase
            .from("projects")
            .select(
              "id, name, project_code, status, progress, contract_value, estimated_cost, current_phase, project_manager_id",
            ),
          supabase.from("invoices").select("id, invoice_number, total, status, due_date"),
          supabase.from("payments").select("amount, payment_date"),
          supabase
            .from("tasks")
            .select("id, title, status, due_at, priority, assigned_to")
            .in("status", ["OPEN", "IN_PROGRESS"])
            .order("due_at", { ascending: true }),
          supabase
            .from("ai_summaries")
            .select("summary, related_type")
            .order("created_at", { ascending: false })
            .limit(4),
          supabase
            .from("activities")
            .select("title, body, created_at")
            .order("created_at", { ascending: false })
            .limit(6),
          loadChangeOrderBudgetRows(),
        ]);

      for (const result of [opps, projects, invoices, payments, tasks, summaries, activities]) {
        if (result.error) throw result.error;
      }

      const opportunities = opps.data ?? [];
      const openStages = [
        "QUALIFIED",
        "SITE_VISIT",
        "DESIGN_SCOPE",
        "ESTIMATE",
        "PROPOSAL",
        "NEGOTIATION",
      ];
      const pipeline = opportunities.filter((o) => openStages.includes(o.stage));
      const activePipeline = pipeline.reduce((sum, o) => sum + Number(o.estimated_value), 0);

      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const wonThisMonth = opportunities
        .filter((o) => o.won_at && new Date(o.won_at) >= monthStart)
        .reduce((sum, o) => sum + Number(o.estimated_value), 0);

      const projectRows = projects.data ?? [];
      const activeProjects = projectRows.filter(
        (p) => !["COMPLETE", "CANCELLED"].includes(p.status),
      );
      const projectedRevenue = calcProjectPortfolio(
        activeProjects,
        changeOrders.data,
        [],
      ).contracted;

      const invoiceRows = invoices.data ?? [];
      const collected = (payments.data ?? []).reduce((sum, p) => sum + Number(p.amount), 0);
      const invoiced = invoiceRows
        .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
        .reduce((sum, i) => sum + Number(i.total), 0);
      const outstanding = Math.max(0, invoiced - collected);
      const overdue = invoiceRows.filter((i) => i.status === "OVERDUE");

      const stageTotals = openStages.map((stage) => ({
        stage,
        value: pipeline
          .filter((o) => o.stage === stage)
          .reduce((s, o) => s + Number(o.estimated_value), 0),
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

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const overdueTasks = (tasks.data ?? []).filter((t) => t.due_at && new Date(t.due_at) < today);
      const workload = new Map<string, number>();
      for (const task of tasks.data ?? []) {
        const key = task.assigned_to ?? "Unassigned";
        workload.set(key, (workload.get(key) ?? 0) + 1);
      }

      return {
        activePipeline,
        wonThisMonth,
        activeProjects,
        projectedRevenue,
        outstanding,
        stageTotals,
        sourceTotals,
        overdue,
        staleProposals,
        overdueTasks,
        workload: [...workload.entries()].sort((a, b) => b[1] - a[1]),
        summaries: summaries.data ?? [],
        activities: activities.data ?? [],
        schemaReady: changeOrders.schemaReady,
      };
    },
  });
}

function CommandCenter() {
  const { data: session } = useOsSession();
  const isOwner = session?.roles.includes("owner_admin") ?? false;

  if (!session) return <OsEmpty message="Loading your workspace…" />;
  return (
    <>
      <DailyBriefing />
      <HomeSnapshot />
      {isOwner ? <OwnerCommandCenter /> : <RoleWorkspace role={session.primaryRole} />}
    </>
  );
}

function OwnerCommandCenter() {
  const { data: session } = useOsSession();
  const { data, isLoading, error, refetch } = useCommandCenter();
  const firstName = session?.fullName?.split(" ")[0] ?? "there";
  const linkClass =
    "inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline";

  return (
    <>
      <section
        className="os-home-hero mb-6 overflow-hidden rounded-xl border border-[var(--os-border)]"
        style={{
          backgroundImage: `linear-gradient(90deg, var(--os-hero-start) 0%, var(--os-hero-mid) 55%, var(--os-hero-end) 100%), url(${heroImage})`,
        }}
      >
        <div className="flex min-h-48 flex-wrap items-end justify-between gap-5 p-6 sm:p-8">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[.16em] text-accent">
              DPG Outdoor Living · Your workspace
            </p>
            <h1 className="text-3xl font-semibold text-[var(--os-hero-foreground)] sm:text-4xl">
              {greeting()}, {firstName}.
            </h1>
            <p className="mt-3 text-sm text-[var(--os-hero-muted)]">
              Your projects, priorities, and next steps in one place.
            </p>
          </div>
          <OsActionLink
            to="/os/tasks"
            className="border-accent bg-accent text-accent-foreground hover:text-accent-foreground"
          >
            Open tasks
          </OsActionLink>
        </div>
      </section>
      {error ? (
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            We couldn't load your workspace.
          </p>
          <OsActionButton action="open" className="mt-3" onClick={() => void refetch()}>
            Try again
          </OsActionButton>
        </OsCard>
      ) : isLoading || !data ? (
        <OsCard>
          <p role="status" className="text-sm text-muted-foreground">
            Loading your workspace…
          </p>
        </OsCard>
      ) : (
        <div className="space-y-6">
          {!data.schemaReady ? (
            <OsCard className="border-accent/40">
              <p className="text-sm text-muted-foreground">
                The workspace is open using the existing project records. Apply migrations 0005–0007
                to enable project materials and change-order budget controls.
              </p>
            </OsCard>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <OsMetric
              label="Sales pipeline"
              value={money(data.activePipeline)}
              hint="Open opportunities"
              icon={<ChartNoAxesCombined className="h-5 w-5" />}
              action={<OsActionLink to="/os/opportunities">View pipeline</OsActionLink>}
            />
            <OsMetric
              label="Active projects"
              value={String(data.activeProjects.length)}
              hint="In planning or underway"
              icon={<HardHat className="h-5 w-5" />}
              action={<OsActionLink to="/os/projects">View projects</OsActionLink>}
            />
            <OsMetric
              label="Outstanding invoices"
              value={money(data.outstanding)}
              hint={`${data.overdue.length} overdue`}
              icon={<Receipt className="h-5 w-5" />}
              action={
                <OsActionLink to="/os/financials" search={{ view: "invoices" }}>
                  View invoices
                </OsActionLink>
              }
            />
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-5">
            <OsCard className="xl:col-span-3">
              <OsSectionTitle>Needs attention</OsSectionTitle>
              <p className="mb-2 text-sm text-muted-foreground">
                Follow-ups and issues to work through next.
              </p>
              {data.overdueTasks.length + data.staleProposals.length + data.overdue.length === 0 ? (
                <div className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  You're up to date. No overdue items.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--os-border)]">
                  {data.overdueTasks.length > 0 ? (
                    <li>
                      <Link
                        to="/os/tasks"
                        search={{ view: "overdue" }}
                        className="group flex items-center gap-4 rounded-lg py-4"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-sm font-semibold text-destructive">
                          {data.overdueTasks.length}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium group-hover:text-accent">
                            Overdue tasks
                          </span>
                          <span className="mt-1 block truncate text-xs text-muted-foreground">
                            {data.overdueTasks
                              .slice(0, 2)
                              .map((t) => t.title)
                              .join(" · ")}
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ) : null}
                  {data.staleProposals.length > 0 ? (
                    <li>
                      <Link
                        to="/os/opportunities"
                        className="group flex items-center gap-4 rounded-lg py-4"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-sm font-semibold text-accent">
                          {data.staleProposals.length}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium group-hover:text-accent">
                            Follow up on proposals
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            Sent more than 3 days ago · {data.staleProposals[0]?.name}
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ) : null}
                  {data.overdue.length > 0 ? (
                    <li>
                      <Link
                        to="/os/financials"
                        className="group flex items-center gap-4 rounded-lg py-4"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-sm font-semibold text-destructive">
                          {data.overdue.length}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium group-hover:text-accent">
                            Overdue invoices
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            Review payment status and follow up.
                          </span>
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ) : null}
                </ul>
              )}
            </OsCard>

            <OsCard className="xl:col-span-2">
              <OsSectionTitle>Active projects</OsSectionTitle>
              {data.activeProjects.length === 0 ? (
                <OsEmpty message="No active projects yet." />
              ) : (
                <ul className="divide-y divide-[var(--os-border)]">
                  {data.activeProjects.slice(0, 5).map((project) => (
                    <li key={project.id} className="py-3 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium">{project.name}</p>
                        <OsActionLink to="/os/projects/$id" params={{ id: project.id }}>
                          Open project
                        </OsActionLink>
                      </div>
                      <div className="mb-2 mt-1 flex justify-between gap-3 text-xs text-muted-foreground">
                        <span>{project.current_phase ?? labelize(project.status)}</span>
                        <span>{project.progress}%</span>
                      </div>
                      <OsBar value={project.progress} max={100} />
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/os/projects" className={`${linkClass} mt-4`}>
                View all projects <ArrowRight className="h-4 w-4" />
              </Link>
            </OsCard>
          </div>

          <details className="group/overview rounded-xl border border-[var(--os-border)] bg-[var(--os-card)]">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 p-5 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-sm font-semibold">Business overview</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Sales breakdown, recent activity, and record summaries
                </span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/overview:rotate-180" />
            </summary>
            <div className="space-y-5 border-t border-[var(--os-border)] p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <OsMetric label="Won this month" value={money(data.wonThisMonth)} />
                <OsMetric
                  label="Active project contract value"
                  value={money(data.projectedRevenue)}
                />
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <section>
                  <OsSectionTitle>Pipeline by stage</OsSectionTitle>
                  <ul className="space-y-3">
                    {data.stageTotals.map((row) => (
                      <li key={row.stage}>
                        <div className="mb-1.5 flex justify-between gap-3 text-sm">
                          <span>{labelize(row.stage)}</span>
                          <span className="text-muted-foreground">
                            {row.count} · {money(row.value)}
                          </span>
                        </div>
                        <OsBar
                          value={row.value}
                          max={Math.max(...data.stageTotals.map((stage) => stage.value), 1)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <OsSectionTitle>Open task workload</OsSectionTitle>
                  {data.workload.length === 0 ? (
                    <OsEmpty message="No open assigned tasks." />
                  ) : (
                    <ul className="space-y-3">
                      {data.workload.slice(0, 6).map(([person, count]) => (
                        <li
                          key={person}
                          className="flex items-center justify-between gap-3 text-sm"
                        >
                          <span className="truncate">
                            {person === "Unassigned" ? person : "Assigned team member"}
                          </span>
                          <span className="shrink-0 text-muted-foreground">{count} open</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <OsSectionTitle>Opportunity value by source</OsSectionTitle>
                  {data.sourceTotals.length === 0 ? (
                    <OsEmpty message="No opportunity data yet." />
                  ) : (
                    <ul className="space-y-3">
                      {data.sourceTotals.map((row) => (
                        <li key={row.source}>
                          <div className="mb-1.5 flex justify-between gap-3 text-sm">
                            <span>{row.source}</span>
                            <span className="text-muted-foreground">{money(row.value)}</span>
                          </div>
                          <OsBar
                            value={row.value}
                            max={Math.max(...data.sourceTotals.map((source) => source.value), 1)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <OsSectionTitle>Recent activity</OsSectionTitle>
                  {data.activities.length === 0 ? (
                    <OsEmpty message="No recent activity." />
                  ) : (
                    <ul className="space-y-3">
                      {data.activities.map((activity, i) => (
                        <li key={i}>
                          <p className="text-sm">{activity.title}</p>
                          {activity.body ? (
                            <p className="mt-1 text-xs text-muted-foreground">{activity.body}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                {data.summaries.length > 0 ? (
                  <section>
                    <OsSectionTitle>Record summaries</OsSectionTitle>
                    <ul className="space-y-3">
                      {data.summaries.map((summary, i) => (
                        <li key={i} className="text-sm text-muted-foreground">
                          <span className="mb-1 block text-xs text-accent">
                            {labelize(summary.related_type)}
                          </span>
                          {summary.summary}
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
              <Link to="/os/reports" className={linkClass}>
                Open reports <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </details>
        </div>
      )}
    </>
  );
}
