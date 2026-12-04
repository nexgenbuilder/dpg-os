import {readCompleteRows} from "@/lib/agent-core/complete-rows";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { OsActionButton, OsActionLink } from "@/components/os/os-actions";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import {
  labelize,
  money,
  OsBar,
  OsCard,
  OsEmpty,
  OsMetric,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  shortDate,
} from "@/components/os/os-ui";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const OPEN_STAGES = [
  "QUALIFIED",
  "SITE_VISIT",
  "DESIGN_SCOPE",
  "ESTIMATE",
  "PROPOSAL",
  "NEGOTIATION",
];

function useMyWork(userId: string | undefined) {
  return useQuery({
    queryKey: ["os-my-work", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [tasks, leads, opps, projects, activities] = await Promise.all([
        supabase.from("tasks").select("*").order("due_at", { ascending: true, nullsFirst: false }),
        supabase
          .from("leads")
          .select(
            "id, lead_code, first_name, last_name, city, status, assigned_to, created_at, next_action, next_action_at",
          ),
        supabase
          .from("opportunities")
          .select("id, name, stage, estimated_value, assigned_to, proposal_sent_at, next_action"),
        supabase
          .from("projects")
          .select(
            "id, name, project_code, status, progress, contract_value, project_manager_id, sales_rep_id, current_phase, target_completion",
          ),
        supabase
          .from("activities")
          .select("title, body, created_at")
          .order("created_at", { ascending: false })
          .limit(6),
      ]);
      for (const result of [tasks, leads, opps, projects, activities]) {
        if (result.error) throw result.error;
      }
      return {
        tasks: tasks.data ?? [],
        leads: leads.data ?? [],
        opps: opps.data ?? [],
        projects: projects.data ?? [],
        activities: activities.data ?? [],
      };
    },
  });
}

function TaskList({
  tasks,
}: {
  tasks: { id: string; title: string; due_at: string | null; task_type: string }[];
}) {
  if (tasks.length === 0) return <OsEmpty message="Nothing due." />;
  return (
    <ul className="space-y-3">
      {tasks.slice(0, 6).map((t) => (
        <li key={t.id} className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-foreground">{t.title}</p>
            <p className="text-xs text-muted-foreground">{labelize(t.task_type)}</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">{shortDate(t.due_at)}</span>
        </li>
      ))}
    </ul>
  );
}

function Recommendations({ items }: { items: string[] }) {
  return (
    <OsCard>
      <OsSectionTitle>
        <span className="inline-flex items-center gap-2 text-accent">
          <CheckCircle2 className="h-4 w-4" /> Next steps
        </span>
      </OsSectionTitle>
      {items.length === 0 ? (
        <OsEmpty message="Nothing needs your attention right now." />
      ) : (
        <ul className="space-y-3 text-sm text-muted-foreground">
          {items.slice(0, 5).map((i) => (
            <li key={i} className="border-l-2 border-accent/60 pl-3">
              {i}
            </li>
          ))}
        </ul>
      )}
    </OsCard>
  );
}

export function RoleWorkspace({ role }: { role: string }) {
  const { data: session } = useOsSession();
  const { data, isLoading, error, refetch } = useMyWork(session?.userId);
  const firstName = session?.fullName?.split(" ")[0] ?? "there";
  const uid = session?.userId;

  if (error) {
    return (
      <>
        <OsPageHeader eyebrow="My day" title={`${greeting()}, ${firstName}.`} />
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            We couldn't load your workspace: {error.message}
          </p>
          <OsActionButton action="open" className="mt-4" onClick={() => void refetch()}>
            Try again
          </OsActionButton>
        </OsCard>
      </>
    );
  }

  if (isLoading || !data) {
    return (
      <>
        <OsPageHeader eyebrow="My Day" title={`${greeting()}, ${firstName}.`} />
        <OsCard>
          <p className="text-sm text-muted-foreground">Loading your day…</p>
        </OsCard>
      </>
    );
  }

  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const openTasks = data.tasks.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS");
  const myTasks = openTasks.filter((t) => t.assigned_to === uid);
  const dueToday = myTasks.filter((t) => t.due_at && new Date(t.due_at) <= today);

  if (role === "project_manager" || role === "field") {
    const myProjects =
      role === "field" ? data.projects : data.projects.filter((p) => p.project_manager_id === uid);
    const active = myProjects.filter((p) => !["COMPLETE", "CANCELLED"].includes(p.status));
    const attention = active.filter((p) => p.status === "ON_HOLD" || Number(p.progress) < 20);

    return (
      <>
        <OsPageHeader
          eyebrow={role === "field" ? "Field workspace" : "Project management workspace"}
          title={`${greeting()}, ${firstName}.`}
          subtitle={
            role === "field"
              ? "Available job information and your assigned tasks."
              : "Your projects, tasks, materials, and decisions for today."
          }
        />
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <OsMetric label="Active projects" value={String(active.length)} accent />
          <OsMetric label="Needs attention" value={String(attention.length)} />
          <OsMetric label="My tasks" value={String(myTasks.length)} />
          <OsMetric label="Due today" value={String(dueToday.length)} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <OsCard className="lg:col-span-2">
            <OsSectionTitle>
              {role === "field" ? "Available projects" : "Assigned projects"}
            </OsSectionTitle>
            <ul className="space-y-4">
              {active.map((p) => (
                <li key={p.id}>
                  <div className="flex items-baseline justify-between text-sm">
                    <Link
                      to="/os/projects/$id"
                      params={{ id: p.id }}
                      className="text-foreground hover:text-accent"
                    >
                      {p.name}
                    </Link>
                    <span className="text-muted-foreground">
                      {labelize(p.status)} · {p.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <OsBar value={Number(p.progress)} max={100} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.current_phase ?? "Phase not set"} · target {shortDate(p.target_completion)}
                  </p>
                </li>
              ))}
              {active.length === 0 ? (
                <OsEmpty
                  message={
                    role === "field"
                      ? "No active projects are available."
                      : "No active projects assigned to you."
                  }
                />
              ) : null}
            </ul>
          </OsCard>
          <div className="space-y-4">
            <OsCard>
              <OsSectionTitle>My tasks</OsSectionTitle>
              <TaskList tasks={myTasks} />
              <Link
                to="/os/tasks"
                className="mt-4 block text-xs uppercase tracking-[0.14em] text-accent"
              >
                All tasks →
              </Link>
            </OsCard>
            <Recommendations
              items={[
                ...attention.map(
                  (p) => `${p.name} needs review — ${labelize(p.status)} at ${p.progress}%.`,
                ),
                ...dueToday.slice(0, 2).map((t) => `${t.title} is due today.`),
              ]}
            />
            <OsActionLink to="/os/projects">Open all projects</OsActionLink>
          </div>
        </div>
        <div className="mt-4">
          <OsCard>
            <OsSectionTitle>Recent field activity</OsSectionTitle>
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
      </>
    );
  }

  if (role === "estimator") return <EstimatorWorkspace firstName={firstName} myTasks={myTasks} />;

  if (role === "accounting") {
    return <AccountingWorkspace firstName={firstName} myTasks={myTasks} />;
  }

  // Sales representative / business development
  const myLeads = data.leads.filter((l) => l.assigned_to === uid);
  const newLeads = myLeads.filter((l) => l.status === "NEW");
  const myOpps = data.opps.filter((o) => o.assigned_to === uid && OPEN_STAGES.includes(o.stage));
  const pipelineValue = myOpps.reduce((s, o) => s + Number(o.estimated_value), 0);
  const staleProposals = myOpps.filter(
    (o) =>
      o.stage === "PROPOSAL" &&
      o.proposal_sent_at &&
      Date.now() - new Date(o.proposal_sent_at).getTime() > 3 * 86_400_000,
  );
  const followUpsDue = myLeads.filter(
    (lead) => lead.next_action_at && new Date(lead.next_action_at).getTime() <= today.getTime(),
  );

  return (
    <>
      <OsPageHeader
        eyebrow="Sales workspace"
        title={`${greeting()}, ${firstName}.`}
        subtitle="Your pipeline, your leads and today's priorities."
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <OsMetric label="My pipeline" value={money(pipelineValue)} accent />
        <OsMetric label="Open deals" value={String(myOpps.length)} />
        <OsMetric label="New leads" value={String(newLeads.length)} />
        <OsMetric label="Follow-ups due" value={String(followUpsDue.length)} />
        <OsMetric
          label="Open proposals"
          value={String(myOpps.filter((o) => o.stage === "PROPOSAL").length)}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <OsCard className="lg:col-span-2">
          <OsSectionTitle>My pipeline</OsSectionTitle>
          {myOpps.length === 0 ? (
            <OsEmpty message="No open deals assigned to you." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {myOpps.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <Link
                      to="/os/opportunities/$id"
                      params={{ id: o.id }}
                      className="text-sm text-foreground hover:text-accent"
                    >
                      {o.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {o.next_action ?? "No next action set"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <OsPill label={labelize(o.stage)} tone="accent" />
                    <span className="text-sm text-muted-foreground">
                      {money(Number(o.estimated_value))}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </OsCard>

        <div className="space-y-4">
          <OsCard>
            <OsSectionTitle>Today's priorities</OsSectionTitle>
            <TaskList tasks={myTasks} />
            <Link
              to="/os/tasks"
              className="mt-4 block text-xs uppercase tracking-[0.14em] text-accent"
            >
              All tasks →
            </Link>
          </OsCard>
          <Recommendations
            items={[
              ...staleProposals.map(
                (o) =>
                  `Call ${o.name} — the proposal has been open for ${Math.floor(
                    (Date.now() - new Date(o.proposal_sent_at as string).getTime()) / 86_400_000,
                  )} days.`,
              ),
              ...newLeads
                .slice(0, 3)
                .map(
                  (l) =>
                    `New lead ${l.first_name} ${l.last_name} in ${l.city ?? "your area"} hasn't been contacted.`,
                ),
              ...followUpsDue
                .slice(0, 3)
                .map(
                  (lead) =>
                    `${lead.first_name} ${lead.last_name}: ${lead.next_action ?? "Follow up is due"}.`,
                ),
            ]}
          />
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <OsCard>
          <OsSectionTitle>My new leads</OsSectionTitle>
          {newLeads.length === 0 ? (
            <OsEmpty message="No untouched leads." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {newLeads.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link
                    to="/os/leads/$id"
                    params={{ id: l.id }}
                    className="text-sm text-foreground hover:text-accent"
                  >
                    {l.first_name} {l.last_name}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {l.lead_code} · {l.city ?? "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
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
    </>
  );
}

function AccountingWorkspace({
  firstName,
  myTasks,
}: {
  firstName: string;
  myTasks: { id: string; title: string; due_at: string | null; task_type: string }[];
}) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["os-accounting-workspace"],
    queryFn: async () => {
      const [invoices, payments, expenses, projects] = await Promise.all([
        supabase.from("invoices").select("id, invoice_number, total, status, due_date, project_id"),
        supabase
          .from("payments")
          .select("id, payment_code, amount, payment_date, method")
          .order("payment_date", { ascending: false }),
        readCompleteRows((from,to)=>supabase.from("expenses").select("id,vendor,category,amount,expense_date,project_id",{count:"exact"}).order("expense_date",{ascending:false}).order("id").range(from,to)),
        supabase.from("projects").select("id, name, contract_value, estimated_cost, status"),
      ]);
      for (const result of [invoices, payments, projects]) {
        if (result.error) throw result.error;
      }
      return {
        invoices: invoices.data ?? [],
        payments: payments.data ?? [],
        expenses,
        projects: projects.data ?? [],
      };
    },
  });

  const invoices = data?.invoices ?? [];
  const payments = data?.payments ?? [];
  const collected = payments.reduce((s, p) => s + Number(p.amount), 0);
  const invoiced = invoices
    .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
    .reduce((s, i) => s + Number(i.total), 0);
  const overdue = invoices.filter((i) => i.status === "OVERDUE");
  const expenses = data?.expenses ?? [];
  const expenseTotal = expenses.reduce((s, e) => s + Number(e.amount), 0);

  if (error) {
    return (
      <>
        <OsPageHeader eyebrow="Accounting workspace" title={`${greeting()}, ${firstName}.`} />
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            We couldn't load accounting records: {error.message}
          </p>
          <OsActionButton action="open" className="mt-4" onClick={() => void refetch()}>
            Try again
          </OsActionButton>
        </OsCard>
      </>
    );
  }

  if (isLoading) return <OsEmpty message="Loading accounting workspace…" />;

  return (
    <>
      <OsPageHeader
        eyebrow="Accounting workspace"
        title={`${greeting()}, ${firstName}.`}
        subtitle="Receivables, payments and project costs."
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <OsMetric label="Outstanding" value={money(Math.max(0, invoiced - collected))} accent />
        <OsMetric label="Collected" value={money(collected)} />
        <OsMetric label="Overdue invoices" value={String(overdue.length)} />
        <OsMetric label="All recorded expenses" value={money(expenseTotal)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <OsCard className="lg:col-span-2">
          <OsSectionTitle>Overdue and open invoices</OsSectionTitle>
          <ul className="divide-y divide-[var(--os-border)]">
            {invoices
              .filter((i) => ["OVERDUE", "SENT", "PARTIAL", "VIEWED"].includes(i.status))
              .map((i) => (
                <li
                  key={i.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5"
                >
                  <span className="truncate text-sm text-foreground">{i.invoice_number}</span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-2 text-sm text-muted-foreground">
                    due {shortDate(i.due_date)}
                    <OsPill
                      label={labelize(i.status)}
                      tone={i.status === "OVERDUE" ? "warn" : "muted"}
                    />
                    {money(Number(i.total))}
                  </span>
                </li>
              ))}
          </ul>
          <Link
            to="/os/financials"
            className="mt-4 block text-xs uppercase tracking-[0.14em] text-accent"
          >
            Open financials →
          </Link>
        </OsCard>

        <div className="space-y-4">
          <OsCard>
            <OsSectionTitle>My tasks</OsSectionTitle>
            <TaskList tasks={myTasks} />
          </OsCard>
          <OsCard>
            <OsSectionTitle>Recent transactions</OsSectionTitle>
            <ul className="space-y-2.5 text-sm">
              {payments.slice(0, 5).map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span className="text-foreground">{p.payment_code}</span>
                  <span className="text-muted-foreground">
                    {money(Number(p.amount))} · {shortDate(p.payment_date)}
                  </span>
                </li>
              ))}
            </ul>
          </OsCard>
        </div>
      </div>
    </>
  );
}

function EstimatorWorkspace({
  firstName,
  myTasks,
}: {
  firstName: string;
  myTasks: { id: string; title: string; due_at: string | null; task_type: string }[];
}) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["os-estimator-workspace"],
    queryFn: async () => {
      const [estimates, versions, contacts, companies, properties] = await Promise.all([
        supabase
          .from("estimates")
          .select("id, name, estimate_code, contact_id, company_id, property_id")
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        supabase.from("estimate_versions").select("id, estimate_id, version_number, status"),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("companies").select("id, name"),
        supabase.from("properties").select("id, address, city"),
      ]);
      for (const result of [estimates, versions, contacts, companies, properties]) {
        if (result.error) throw result.error;
      }
      const contactNames = new Map(
        (contacts.data ?? []).map((contact) => [
          contact.id,
          `${contact.first_name} ${contact.last_name}`,
        ]),
      );
      const companyNames = new Map(
        (companies.data ?? []).map((company) => [company.id, company.name]),
      );
      const propertyLabels = new Map(
        (properties.data ?? []).map((property) => [
          property.id,
          [property.address, property.city].filter(Boolean).join(", "),
        ]),
      );
      return (estimates.data ?? [])
        .map((estimate) => ({
          ...estimate,
          latest: (versions.data ?? [])
            .filter((version) => version.estimate_id === estimate.id)
            .sort((a, b) => b.version_number - a.version_number)[0],
          customer: estimate.contact_id
            ? contactNames.get(estimate.contact_id)
            : estimate.company_id
              ? companyNames.get(estimate.company_id)
              : null,
          property: estimate.property_id ? propertyLabels.get(estimate.property_id) : null,
        }))
        .filter((estimate) =>
          ["DRAFT", "IN_REVIEW", "APPROVED", "SENT"].includes(estimate.latest?.status ?? ""),
        );
    },
  });
  return (
    <>
      <OsPageHeader
        title={`${greeting()}, ${firstName}.`}
        subtitle="Build estimates, review pricing, and prepare proposals."
        actions={
          <Link
            to="/os/estimating"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground"
          >
            Open estimates <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <OsCard className="lg:col-span-2">
          <OsSectionTitle>Estimates in progress</OsSectionTitle>
          {error ? (
            <div role="alert">
              <p className="text-sm text-destructive">We couldn't load the estimates.</p>
              <button className="mt-3 text-sm text-accent" onClick={() => refetch()}>
                Try again
              </button>
            </div>
          ) : isLoading ? (
            <OsEmpty message="Loading estimates…" />
          ) : !data?.length ? (
            <OsEmpty message="No estimates in progress. Open Estimates to start one." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {data.slice(0, 6).map((estimate) => (
                <li
                  key={estimate.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div>
                    <Link
                      to="/os/estimating/$id"
                      params={{ id: estimate.id }}
                      className="text-sm font-medium hover:text-accent"
                    >
                      {estimate.name}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {[
                        estimate.estimate_code,
                        estimate.customer,
                        estimate.property,
                        `Version ${estimate.latest?.version_number}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <OsPill label={labelize(estimate.latest?.status)} />
                </li>
              ))}
            </ul>
          )}
          <Link
            to="/os/estimating"
            className="mt-4 inline-flex items-center gap-2 text-sm text-accent"
          >
            View all estimates <ArrowRight className="h-4 w-4" />
          </Link>
        </OsCard>
        <OsCard>
          <OsSectionTitle>My tasks</OsSectionTitle>
          <TaskList tasks={myTasks} />
          <Link to="/os/tasks" className="mt-4 block text-sm text-accent">
            View all tasks →
          </Link>
        </OsCard>
      </div>
    </>
  );
}
