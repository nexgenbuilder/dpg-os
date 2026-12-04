import {loadEffectiveExpenseCosts} from "@/lib/effective-expense-costs";
import { ProjectFieldReports } from "@/components/os/project-field-reports";
import { ConstructionPlanningCard } from "@/components/os/construction-planning-card";
import { ConstructionBriefCard } from "@/components/os/construction-brief-card";
import { ProjectPhotos } from "@/components/os/project-photos";
import { StartBidButton } from "@/components/os/start-bid-button";
import { RecordTimeline } from "@/components/os/record-timeline";
import { ProjectMaterials } from "@/components/os/project-materials";
import { ProjectBudget } from "@/components/os/project-budget";
import { ProjectChangeOrders } from "@/components/os/project-change-orders";
import { calcProjectBudget } from "@/lib/estimating/calc";
import { budgetMoney } from "@/lib/change-orders";
import { ProjectStatusButton } from "@/components/os/project-status";
import { materialProgress } from "@/lib/project-materials";
import { OsActionButton, OsActionLink } from "@/components/os/os-actions";
import { OsFinancialRecordButton } from "@/components/os/os-financial-record";
import { OsTable } from "@/components/os/os-form";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  loadOriginalProjectBudget,
  loadProjectChangeOrders,
  loadProjectMaterials,
} from "@/lib/project-schema";
import {
  labelize,
  money,
  OsBar,
  OsCard,
  OsEmpty,
  OsField,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  shortDate,
} from "@/components/os/os-ui";
import { statusTone } from "./os.projects.index";

export const Route = createFileRoute("/_authenticated/os/projects/$id")({
  head: () => ({ meta: [{ title: "Project — DPG OS" }, { name: "description", content: "Review DPG project records, materials and linked bid conversations." }, { property: "og:title", content: "Project — DPG OS" }, { property: "og:description", content: "Review DPG project records, materials and linked bid conversations." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (search: Record<string, unknown>): { view?: string } => ({
    view:
      typeof search["view"] === "string" &&
      [
        "overview",
        "photos",
        "history",
        "scope",
        "materials",
        "changes",
        "financials",
        "tasks",
        "timeline",
        "client",
        "activity",
      ].includes(search["view"])
        ? search["view"]
        : "overview",
  }),
  component: ProjectDetail,
});

function ProjectDetail() {
  const { id } = Route.useParams();
  const tab = Route.useSearch().view ?? "overview";
  const navigate = Route.useNavigate();
  const setTab = (view: string) => {
    void navigate({ search: { view }, replace: true });
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["os-project", id],
    queryFn: async () => {
      const [
        project,
        scopes,
        changeOrders,
        milestones,
        invoices,
        payments,
        expenses,
        tasks,
        activities,
        materials,
        budget,
        profiles,
      ] = await Promise.all([
        supabase.from("projects").select("*").eq("id", id).maybeSingle(),
        supabase.from("project_scopes").select("*").eq("project_id", id).order("sort_order"),
        loadProjectChangeOrders(id),
        supabase.from("project_milestones").select("*").eq("project_id", id).order("sort_order"),
        supabase.from("invoices").select("*").eq("project_id", id).order("issue_date"),
        supabase.from("payments").select("*").eq("project_id", id).order("payment_date"),
        loadEffectiveExpenseCosts(supabase,id),
        supabase
          .from("tasks")
          .select("*")
          .eq("related_type", "project")
          .eq("related_id", id)
          .order("due_at"),
        supabase
          .from("activities")
          .select("*")
          .eq("related_type", "project")
          .eq("related_id", id)
          .order("created_at", { ascending: false }),
        loadProjectMaterials(id),
        loadOriginalProjectBudget(id),
        supabase.from("profiles").select("id, full_name"),
      ]);
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      for (const result of [
        project,
        scopes,
        milestones,
        invoices,
        payments,
        tasks,
        activities,
        profiles,
      ]) {
        if (result.error) throw result.error;
      }
      const record = project.data;
      let contactName: string | null = null;
      let companyName: string | null = null;
      if (record?.contact_id) {
        const { data: c } = await supabase
          .from("contacts")
          .select("first_name, last_name, email, phone")
          .eq("id", record.contact_id)
          .maybeSingle();
        contactName = c ? `${c.first_name} ${c.last_name}` : null;
      }
      if (record?.company_id) {
        const { data: c } = await supabase
          .from("companies")
          .select("name")
          .eq("id", record.company_id)
          .maybeSingle();
        companyName = c?.name ?? null;
      }
      return {
        record,
        scopes: scopes.data ?? [],
        changeOrders: changeOrders.data,
        milestones: milestones.data ?? [],
        invoices: invoices.data ?? [],
        payments: payments.data ?? [],
        expenses,
        tasks: tasks.data ?? [],
        activities: activities.data ?? [],
        materials: materials.data,
        budget: budget.data,
        schemaReady: changeOrders.schemaReady && materials.schemaReady && budget.schemaReady,
        pm: record?.project_manager_id ? (names.get(record.project_manager_id) ?? null) : null,
        rep: record?.sales_rep_id ? (names.get(record.sales_rep_id) ?? null) : null,
        contactName,
        companyName,
      };
    },
  });

  if (isLoading) return <OsEmpty message="Loading project…" />;
  if (error)
    return (
      <OsCard>
        <p role="alert">Could not load the project: {error.message}</p>
        <OsActionButton action="open" onClick={() => void refetch()}>
          Retry project
        </OsActionButton>
      </OsCard>
    );
  const p = data?.record;
  if (!p) return <OsEmpty message="Project not found." />;

  const invoiced = (data?.invoices ?? [])
    .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
    .reduce((s, i) => s + Number(i.total ?? 0), 0);
  const collected = (data?.payments ?? []).reduce((s, x) => s + Number(x.amount ?? 0), 0);
  const actualCost = (data?.expenses ?? []).reduce((s, x) => s + Number(x.amount ?? 0), 0);
  const currentBudget = calcProjectBudget(p, data?.changeOrders ?? [], actualCost);
  const {
    currentContract,
    approvedContractChange: approvedCo,
    projectedProfit,
    marginPercent: margin,
  } = currentBudget;
  const openTasks = (data?.tasks ?? []).filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS");
  const nextMilestone = (data?.milestones ?? []).find((m) => !m.completed_at);

  const materialRows = (data?.materials ?? [])
    .filter((m) => !m.is_archived && !m.reconciled_to_id)
    .map((m) => ({
      id: m.id,
      name: m.name,
      unit: m.unit_code,
      shortage: materialProgress(m).remaining,
    }));

  return (
    <>
      <Link
        to="/os/projects"
        className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All projects
      </Link>

      <OsPageHeader
        eyebrow={`${p.project_code} · ${p.lead_source ?? "Direct"}`}
        title={p.name}
        subtitle={[data?.companyName, data?.contactName, p.city].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OsEditRecordButton table="projects" id={p.id} />
            <StartBidButton input={{ projectId: p.id }} />
            <ProjectStatusButton project={p} />
            <OsPill label={labelize(p.status)} tone={statusTone(p.status)} />
          </div>
        }
      />

      {!data.schemaReady ? (
        <OsCard className="mb-5 border-accent/40">
          <p className="text-sm text-muted-foreground">
            Project materials and change-order controls are waiting for migrations 0005–0007. The
            existing project records remain available while that upgrade is applied.
          </p>
        </OsCard>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Progress
          </p>
          <p className="display mt-2 text-2xl leading-none text-accent">{p.progress}%</p>
          <div className="mt-3">
            <OsBar value={Number(p.progress ?? 0)} max={100} />
          </div>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Current contract
          </p>
          <p className="display mt-2 text-2xl leading-none text-foreground">
            {money(currentContract)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {money(Number(p.contract_value ?? 0))} original + {money(approvedCo)} change orders
          </p>
          <OsActionButton action="open" className="mt-3" onClick={() => setTab("financials")}>
            View contract details
          </OsActionButton>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Collected
          </p>
          <p className="display mt-2 text-2xl leading-none text-foreground">{money(collected)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {money(invoiced - collected)} outstanding
          </p>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Projected gross profit
          </p>
          <p className="display mt-2 text-2xl leading-none text-foreground">
            {projectedProfit === null ? "Cost review needed" : money(projectedProfit)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {margin === null
              ? `${currentBudget.missingCostCount} change-order costs not recorded`
              : `${margin}% margin`}
          </p>
        </OsCard>
      </div>

      <OsTabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "scope", label: "Scope" },
          { id: "materials", label: "Materials" },
          { id: "changes", label: "Change orders" },
          { id: "financials", label: "Financials" },
          { id: "tasks", label: "Tasks" },
          { id: "timeline", label: "Timeline" },
          { id: "client", label: "Client" },
          { id: "photos", label: "Photos" },
          { id: "history", label: "History" },
          { id: "activity", label: "Activity" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "overview" ? <ConstructionBriefCard projectId={id} onOpen={setTab}/> : null}

      {tab === "overview" && data?.budget ? (
        <div className="mb-5">
          <ProjectBudget budget={data.budget} />
        </div>
      ) : null}

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <OsCard className="lg:col-span-2">
            <OsSectionTitle>Project summary</OsSectionTitle>
            <p className="text-sm text-foreground">{p.description ?? "No description recorded."}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <OsField label="Current phase" value={p.current_phase ?? "—"} />
              <OsField label="Next milestone" value={nextMilestone?.name ?? "—"} />
              <OsField label="Open tasks" value={String(openTasks.length)} />
              <OsField label="Start" value={shortDate(p.start_date)} />
              <OsField label="Target completion" value={shortDate(p.target_completion)} />
              <OsField label="Actual completion" value={shortDate(p.actual_completion)} />
            </div>
            {p.ai_summary ? (
              <div className="mt-5 border-t border-[var(--os-border)] pt-4">
                <OsSectionTitle>DPG intelligence</OsSectionTitle>
                <p className="text-sm text-foreground">{p.ai_summary}</p>
              </div>
            ) : null}
          </OsCard>
          <div className="space-y-4">
            <OsCard>
              <OsSectionTitle>Team & attribution</OsSectionTitle>
              <div className="space-y-3">
                <OsField label="Project manager" value={data?.pm ?? "Unassigned"} />
                <OsField label="Sales rep" value={data?.rep ?? "Unassigned"} />
                <OsField label="Lead source" value={p.lead_source ?? "—"} />
                <OsField
                  label="Originating opportunity"
                  value={
                    p.opportunity_id ? (
                      <OsActionLink
                        to="/os/opportunities/$id"
                        params={{ id: p.opportunity_id }}
                        className="text-accent hover:underline"
                      >
                        Open opportunity
                      </OsActionLink>
                    ) : (
                      "Created manually"
                    )
                  }
                />
              </div>
            </OsCard>
            {!["COMPLETE", "CANCELLED"].includes(p.status) &&
            materialRows.some((m) => m.shortage > 0) ? (
              <OsCard className="border-accent/50">
                <OsSectionTitle>Materials to allocate</OsSectionTitle>
                <OsActionButton action="open" className="mb-3" onClick={() => setTab("materials")}>
                  Manage project materials
                </OsActionButton>
                {materialRows
                  .filter((m) => m.shortage > 0)
                  .map((m) => (
                    <p key={m.id} className="text-sm text-foreground">
                      {m.name}:{" "}
                      <span className="text-accent">
                        {m.shortage.toLocaleString()} {m.unit} to allocate
                      </span>
                    </p>
                  ))}
              </OsCard>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "scope" && data?.budget ? <ProjectBudget budget={data.budget} showScopes /> : null}

      {tab === "scope" && !data?.budget ? (
        <div className="grid gap-3 md:grid-cols-2">
          {(data?.scopes ?? []).map((s) => {
            const fields = (s.fields ?? {}) as Record<string, unknown>;
            return (
              <OsCard key={s.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
                      {labelize(s.project_type)}
                    </p>
                    <h3 className="display mt-1 text-lg leading-none text-foreground">{s.label}</h3>
                  </div>
                  <p className="display text-lg text-foreground">{money(Number(s.value ?? 0))}</p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {Object.entries(fields).map(([k, v]) => (
                    <OsField key={k} label={labelize(k)} value={String(v)} />
                  ))}
                </div>
                {s.notes ? <p className="mt-4 text-xs text-muted-foreground">{s.notes}</p> : null}
              </OsCard>
            );
          })}
          {(data?.scopes ?? []).length === 0 ? <OsEmpty message="No scope recorded yet." /> : null}
        </div>
      ) : null}

      {tab === "materials" ? (
        <ProjectMaterials
          projectId={p.id}
          status={p.status}
          rows={data?.materials ?? []}
          hasBudget={Boolean(data?.budget)}
        />
      ) : null}

      {tab === "financials" ? (
        <div className="space-y-4">
          {data?.budget ? <ProjectBudget budget={data.budget} /> : null}
          <OsCard>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Current project budget</h2>
              <OsActionButton action="open" onClick={() => setTab("changes")}>
                Manage change orders
              </OsActionButton>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <OsField
                label="Current contract, including approved changes"
                value={budgetMoney(currentBudget.currentContract)}
              />
              <OsField
                label={currentBudget.missingCostCount ? "Known cost budget" : "Current cost budget"}
                value={budgetMoney(currentBudget.knownCostBudget)}
              />
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {budgetMoney(Number(p.estimated_cost))} original cost +{" "}
              {budgetMoney(currentBudget.approvedKnownCostChange)} recorded approved cost changes.{" "}
              {currentBudget.missingCostCount
                ? `${currentBudget.missingCostCount} earlier changes still need their costs recorded.`
                : "Draft and sent requests do not change these totals."}
            </p>
          </OsCard>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <OsCard className="p-4">
              <OsField label="Original contract" value={money(Number(p.contract_value ?? 0))} />
            </OsCard>
            <OsCard className="p-4">
              <OsField label="Change orders" value={money(approvedCo)} />
            </OsCard>
            <OsCard className="p-4">
              <OsField label="Invoiced" value={money(invoiced)} />
            </OsCard>
            <OsCard className="p-4">
              <OsField label="Actual cost to date" value={money(actualCost)} />
            </OsCard>
          </div>
          <OsCard className="p-0">
            <div className="px-4 pt-4">
              <OsSectionTitle>Invoices</OsSectionTitle>
            </div>
            <OsTable head={["Invoice", "Milestone", "Due", "Status", "Total", "Actions"]}>
              {(data?.invoices ?? []).map((i) => (
                <tr key={i.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-4 py-3 text-foreground">{i.invoice_number}</td>
                  <td className="px-4 py-3 text-muted-foreground">{i.milestone ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{shortDate(i.due_date)}</td>
                  <td className="px-4 py-3">
                    <OsPill
                      label={labelize(i.status)}
                      tone={
                        i.status === "PAID" ? "good" : i.status === "OVERDUE" ? "warn" : "muted"
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-right text-foreground">
                    {money(Number(i.total ?? 0))}
                  </td>
                  <td>
                    <OsFinancialRecordButton kind="invoices" id={i.id} />
                  </td>
                </tr>
              ))}
            </OsTable>
            {(data?.invoices ?? []).length === 0 ? <OsEmpty message="No invoices issued." /> : null}
          </OsCard>
          <OsCard>
            <OsSectionTitle>Expenses</OsSectionTitle>
            <ul className="space-y-2">
              {(data?.expenses ?? []).map((e) => (
                <li
                  key={e.id}
                  className="flex justify-between border-b border-[var(--os-border)] pb-2 text-sm last:border-0"
                >
                  <span className="text-foreground">
                    {e.vendor} <span className="text-muted-foreground">· {e.category}{e.allocation_revision>0?" · Allocated receipt":""}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {shortDate(e.expense_date)} · {money(Number(e.amount ?? 0))} <OsFinancialRecordButton kind="expenses" id={e.expense_id}/>
                  </span>
                </li>
              ))}
            </ul>
            {(data?.expenses ?? []).length === 0 ? (
              <OsEmpty message="No expenses recorded." />
            ) : null}
          </OsCard>
        </div>
      ) : null}

      {tab === "changes" ? (
        <ProjectChangeOrders project={p} rows={data?.changeOrders ?? []} />
      ) : null}

      {tab === "tasks" ? (
        <OsCard>
          {(data?.tasks ?? []).length === 0 ? (
            <OsEmpty message="No tasks on this project." />
          ) : (
            <ul className="space-y-3">
              {(data?.tasks ?? []).map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-3 last:border-0"
                >
                  <div>
                    <p className="text-sm text-foreground">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {labelize(t.task_type)} · due {shortDate(t.due_at)}
                    </p>
                  </div>
                  <OsPill
                    label={labelize(t.status)}
                    tone={t.status === "COMPLETED" ? "good" : "muted"}
                  />
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "photos" ? <ProjectPhotos projectId={id} /> : null}
      {tab === "history" ? <RecordTimeline projectId={id} /> : null}
      {tab === "timeline" ? <ConstructionPlanningCard key={p.id} projectId={p.id} currentTarget={p.target_completion}/> : null}

      {tab === "timeline" ? (
        <OsCard>
          <ul className="space-y-4">
            {(data?.milestones ?? []).map((m) => (
              <li key={m.id} className="flex items-start gap-4 border-l-2 border-accent/50 pl-4">
                <div>
                  <p className="text-sm text-foreground">{m.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Due {shortDate(m.due_date)}
                    {m.completed_at ? ` · completed ${shortDate(m.completed_at)}` : ""}
                  </p>
                </div>
                {m.completed_at ? <OsPill label="Complete" tone="good" /> : <OsPill label="Open" />}
              </li>
            ))}
          </ul>
          {(data?.milestones ?? []).length === 0 ? (
            <OsEmpty message="No milestones scheduled." />
          ) : null}
        </OsCard>
      ) : null}

      {tab === "client" ? (
        <OsCard>
          <OsSectionTitle>Client</OsSectionTitle>
          <div className="grid gap-4 sm:grid-cols-2">
            <OsField
              label="Contact"
              value={
                p.contact_id ? (
                  <OsActionLink
                    to="/os/contacts/$id"
                    params={{ id: p.contact_id }}
                    className="text-accent hover:underline"
                  >
                    Open contact · {data?.contactName}
                  </OsActionLink>
                ) : (
                  "—"
                )
              }
            />
            <OsField
              label="Company"
              value={
                p.company_id ? (
                  <OsActionLink
                    to="/os/companies/$id"
                    params={{ id: p.company_id }}
                    className="text-accent hover:underline"
                  >
                    Open company · {data?.companyName}
                  </OsActionLink>
                ) : (
                  "—"
                )
              }
            />
            <OsField label="Property address" value={p.property_address ?? "—"} />
            <OsField label="City" value={p.city ?? "—"} />
          </div>
        </OsCard>
      ) : null}

      {tab === "activity" ? <ProjectFieldReports key={p.id} projectId={p.id} status={p.status}/> : null}

      {tab === "activity" ? (
        <OsCard>
          {(data?.activities ?? []).length === 0 ? (
            <OsEmpty message="No activity recorded yet." />
          ) : (
            <ul className="space-y-4">
              {(data?.activities ?? []).map((a) => (
                <li key={a.id} className="border-l-2 border-accent/50 pl-4">
                  <p className="text-sm text-foreground">{a.title}</p>
                  {a.body ? <p className="mt-1 text-xs text-muted-foreground">{a.body}</p> : null}
                  <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {shortDate(a.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}
    </>
  );
}
