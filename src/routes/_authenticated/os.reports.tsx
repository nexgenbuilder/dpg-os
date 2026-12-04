import { calcProjectPortfolio } from "@/lib/estimating/calc";
import { projectMaterialSummary } from "@/lib/project-materials";
import { OsTable, OsButton } from "@/components/os/os-form";
import { OsActionLink } from "@/components/os/os-actions";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { loadChangeOrderBudgetRows, loadProjectMaterials } from "@/lib/project-schema";
import { WeeklyReportsBar } from "@/components/os/weekly-reports-bar";
import {
  OsBar,
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsMetric,
  OsPageHeader,
  OsSectionTitle,
  labelize,
  money,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/reports")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Reports — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: ReportsPage,
});

const RANGES = [
  { id: "90", label: "Last 90 days" },
  { id: "180", label: "Last 6 months" },
  { id: "365", label: "Last 12 months" },
  { id: "all", label: "All time" },
];

function useReportData() {
  return useQuery({
    queryKey: ["os-reports"],
    queryFn: async () => {
      const [
        leads,
        opportunities,
        projects,
        invoices,
        payments,
        expenses,
        relationships,
        companies,
        contacts,
        profiles,
        materials,
        changeOrders,
      ] = await Promise.all([
        supabase.from("leads").select("id, source, status, created_at, assigned_to"),
        supabase
          .from("opportunities")
          .select(
            "id, name, stage, estimated_value, created_at, won_at, assigned_to, relationship_id",
          ),
        supabase
          .from("projects")
          .select(
            "id, name, project_code, status, contract_value, estimated_cost, progress, created_at, relationship_id",
          ),
        supabase.from("invoices").select("id, total, status, issue_date"),
        supabase.from("payments").select("id, amount, payment_date"),
        supabase.from("expenses").select("id, amount, category, expense_date, project_id"),
        supabase.from("relationships").select("id, company_id, contact_id, tier"),
        supabase.from("companies").select("id, name"),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("profiles").select("id, full_name"),
        loadProjectMaterials(),
        loadChangeOrderBudgetRows(),
      ]);
      for (const response of [
        leads,
        opportunities,
        projects,
        invoices,
        payments,
        expenses,
        relationships,
        companies,
        contacts,
        profiles,
      ]) {
        if (response.error) throw response.error;
      }
      return {
        materials: materials.data,
        changeOrders: changeOrders.data,
        schemaReady: materials.schemaReady && changeOrders.schemaReady,
        leads: leads.data ?? [],
        opportunities: opportunities.data ?? [],
        projects: projects.data ?? [],
        invoices: invoices.data ?? [],
        payments: payments.data ?? [],
        expenses: expenses.data ?? [],
        relationships: relationships.data ?? [],
        companies: companies.data ?? [],
        contacts: contacts.data ?? [],
        profiles: profiles.data ?? [],
      };
    },
  });
}

function withinRange(date: string | null | undefined, range: string): boolean {
  if (range === "all") return true;
  if (!date) return false;
  const days = Number(range);
  return Date.now() - new Date(date).getTime() <= days * 86_400_000;
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const body = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function BreakdownList({
  rows,
  formatter,
}: {
  rows: { label: string; value: number; sub?: string }[];
  formatter: (n: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <OsEmpty message="No data in this range." />;
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm text-foreground">{row.label}</span>
            <span className="shrink-0 text-sm text-muted-foreground">{formatter(row.value)}</span>
          </div>
          <div className="mt-1.5">
            <OsBar value={row.value} max={max} />
          </div>
          {row.sub ? <p className="mt-1 text-xs text-muted-foreground">{row.sub}</p> : null}
        </li>
      ))}
    </ul>
  );
}

function ReportsPage() {
  const { data, isLoading, error, refetch } = useReportData();
  const [range, setRange] = useState("365");
  const [view, setView] = useState("sales");

  const d = data;

  const report = useMemo(() => {
    if (!d) return null;
    const nameOf = (id: string | null) =>
      d.profiles.find((p) => p.id === id)?.full_name ?? "Unassigned";
    const relOf = (id: string | null) => {
      const rel = d.relationships.find((r) => r.id === id);
      if (!rel) return "Direct / no partner";
      const company = d.companies.find((c) => c.id === rel.company_id);
      if (company) return company.name;
      const contact = d.contacts.find((c) => c.id === rel.contact_id);
      return contact ? `${contact.first_name} ${contact.last_name}` : "Relationship";
    };

    const opps = d.opportunities.filter((o) => withinRange(o.created_at, range));
    const won = opps.filter((o) => o.stage === "WON");
    const lost = opps.filter((o) => o.stage === "LOST");
    const openOpps = opps.filter((o) => o.stage !== "WON" && o.stage !== "LOST");
    const leads = d.leads.filter((l) => withinRange(l.created_at, range));
    const payments = d.payments.filter((p) => withinRange(p.payment_date, range));
    const expenses = d.expenses.filter((e) => withinRange(e.expense_date, range));

    const group = (list: { key: string; value: number }[]) => {
      const map = new Map<string, { count: number; value: number }>();
      list.forEach((entry) => {
        const cur = map.get(entry.key) ?? { count: 0, value: 0 };
        map.set(entry.key, { count: cur.count + 1, value: cur.value + entry.value });
      });
      return [...map.entries()].sort((a, b) => b[1].value - a[1].value);
    };

    const pipelineByStage = group(
      openOpps.map((o) => ({ key: o.stage, value: Number(o.estimated_value ?? 0) })),
    );
    const leadSources = group(leads.map((l) => ({ key: l.source ?? "Unknown", value: 1 })));
    const revenueByRep = group(
      won.map((o) => ({ key: nameOf(o.assigned_to), value: Number(o.estimated_value ?? 0) })),
    );
    const portfolio = calcProjectPortfolio(d.projects, d.changeOrders, d.expenses);
    const budgets = new Map(portfolio.rows.map((p) => [p.projectId, p]));
    const byRelationship = group(
      d.projects.map((p) => ({
        key: relOf(p.relationship_id),
        value: budgets.get(p.id)!.currentContract,
      })),
    );
    const projectsByStatus = group(
      d.projects.map((p) => ({ key: p.status, value: budgets.get(p.id)!.currentContract })),
    );
    const expenseByCategory = group(
      expenses.map((e) => ({ key: e.category ?? "Other", value: Number(e.amount ?? 0) })),
    );

    const wonValue = won.reduce((s, o) => s + Number(o.estimated_value ?? 0), 0);
    const openValue = openOpps.reduce((s, o) => s + Number(o.estimated_value ?? 0), 0);
    const closed = won.length + lost.length;
    const conversion = closed > 0 ? Math.round((won.length / closed) * 100) : 0;
    const avgDeal = won.length > 0 ? wonValue / won.length : 0;
    const cycleDays =
      won.length > 0
        ? Math.round(
            won.reduce(
              (s, o) =>
                s +
                (o.won_at && o.created_at
                  ? (new Date(o.won_at).getTime() - new Date(o.created_at).getTime()) / 86_400_000
                  : 0),
              0,
            ) / won.length,
          )
        : 0;

    const contracted = portfolio.contracted;
    const invoiced = d.invoices
      .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
      .reduce((s, i) => s + Number(i.total ?? 0), 0);
    const collected = d.payments.reduce((s, p) => s + Number(p.amount ?? 0), 0);
    const outstanding = Math.max(0, invoiced - collected);
    const recordedCost = expenses.reduce((s, e) => s + Number(e.amount ?? 0), 0);
    const grossProfit = portfolio.projectedProfit;
    const missingCostCount = portfolio.missingCostCount;
    const projectMargins = d.projects
      .map((p) => {
        const budget = budgets.get(p.id)!;
        return {
          id: p.id,
          name: p.name,
          code: p.project_code,
          value: budget.currentContract,
          cost: budget.forecastCost,
          margin: budget.marginPercent,
          missingCosts: budget.missingCostCount,
        };
      })
      .sort((a, b) => b.value - a.value);

    const materialPlans = d.projects.map((p) => ({
      ...p,
      ...projectMaterialSummary(d.materials.filter((m) => m.project_id === p.id)),
    }));
    return {
      materialPlans,
      nameOf,
      leads,
      opps,
      won,
      openOpps,
      payments,
      pipelineByStage,
      leadSources,
      revenueByRep,
      byRelationship,
      projectsByStatus,
      expenseByCategory,
      wonValue,
      openValue,
      conversion,
      avgDeal,
      cycleDays,
      contracted,
      invoiced,
      collected,
      outstanding,
      grossProfit,
      missingCostCount,
      recordedCost,
      projectMargins,
      schemaReady: d.schemaReady,
    };
  }, [d, range]);

  function exportCurrent() {
    if (!report) return;
    const sets: Record<string, (string | number)[][]> = {
      sales: [
        ["Metric", "Value"],
        ["Open pipeline", report.openValue],
        ["Won value", report.wonValue],
        ["Conversion %", report.conversion],
        ["Average deal", Math.round(report.avgDeal)],
        ["Average cycle (days)", report.cycleDays],
        [],
        ["Stage", "Count", "Value"],
        ...report.pipelineByStage.map(([k, v]) => [labelize(k), v.count, v.value]),
        [],
        ["Lead source", "Leads"],
        ...report.leadSources.map(([k, v]) => [k, v.count]),
      ],
      relationships: [
        ["Relationship", "Projects", "Contract value"],
        ...report.byRelationship.map(([k, v]) => [k, v.count, v.value]),
      ],
      projects: [
        ["Project", "Code", "Contract value", "Forecast cost", "Margin %"],
        ...report.projectMargins.map((p) => [
          p.name,
          p.code,
          p.value,
          p.cost ?? "Cost review needed",
          p.margin ?? "Unavailable",
        ]),
        [],
        [
          "Project material plan",
          "Status",
          "Lines",
          "Still to allocate (lines)",
          "DPG planned material value",
          "DPG allocated material value",
          "DPG used material value",
          "Missing rates",
        ],
        ...report.materialPlans.map((p) => [
          p.name,
          p.status,
          p.count,
          p.needsAllocation,
          p.plannedValue,
          p.allocatedValue,
          p.usedValue,
          p.unknownRates,
        ]),
      ],
      financial: [
        ["Metric", "Value"],
        ["Contracted", report.contracted],
        ["Invoiced", report.invoiced],
        ["Collected", report.collected],
        ["Outstanding", report.outstanding],
        ["Recorded expenses (selected range)", report.recordedCost],
        ["Projected gross profit (lifetime)", report.grossProfit ?? "Cost review needed"],
        [],
        ["Expense category", "Entries", "Amount"],
        ...report.expenseByCategory.map(([k, v]) => [k, v.count, v.value]),
      ],
    };
    downloadCsv(`dpg-${view}-report.csv`, sets[view] ?? []);
  }

  return (
    <>
      <OsPageHeader
        eyebrow="Intelligence"
        title="REPORTS"
        subtitle="Every figure below is calculated from stored records — no separate numbers to maintain."
        actions={
          <button
            onClick={exportCurrent}
            className="rounded-sm border border-accent px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            Export CSV
          </button>
        }
      />

      <div className="mb-5">
        <WeeklyReportsBar />
      </div>

      {!error && report && !report.schemaReady ? (
        <OsCard className="mb-4 border-accent/40">
          <p className="text-sm text-muted-foreground">
            Project materials and change-order budget totals will appear after migrations 0005–0007
            are applied.
          </p>
        </OsCard>
      ) : null}

      <OsFilterBar options={RANGES} active={range} onChange={setRange} />
      <OsFilterBar
        options={[
          { id: "sales", label: "Sales" },
          { id: "relationships", label: "Relationships" },
          { id: "projects", label: "Projects" },
          { id: "financial", label: "Financial" },
        ]}
        active={view}
        onChange={setView}
      />

      {error ? (
        <OsCard>
          <p role="alert" className="text-destructive">
            Could not load reports: {error.message}
          </p>
          <OsButton variant="ghost" onClick={() => void refetch()}>
            Retry reports
          </OsButton>
        </OsCard>
      ) : isLoading || !report ? (
        <OsCard>
          <OsEmpty message="Loading reports…" />
        </OsCard>
      ) : view === "sales" ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <OsMetric label="Open pipeline" value={money(report.openValue)} accent />
            <OsMetric
              label="Won value"
              value={money(report.wonValue)}
              hint={`${report.won.length} deals`}
            />
            <OsMetric
              label="Conversion"
              value={`${report.conversion}%`}
              hint="Won of closed deals"
            />
            <OsMetric label="Average deal" value={money(report.avgDeal)} />
            <OsMetric
              label="Sales cycle"
              value={`${report.cycleDays} days`}
              hint="Created to won"
            />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <OsCard>
              <OsSectionTitle>Pipeline by stage</OsSectionTitle>
              <BreakdownList
                rows={report.pipelineByStage.map(([k, v]) => ({
                  label: labelize(k),
                  value: v.value,
                  sub: `${v.count} opportunities`,
                }))}
                formatter={money}
              />
            </OsCard>
            <OsCard>
              <OsSectionTitle>Lead sources</OsSectionTitle>
              <BreakdownList
                rows={report.leadSources.map(([k, v]) => ({ label: k, value: v.count }))}
                formatter={(n) => `${n} leads`}
              />
            </OsCard>
            <OsCard>
              <OsSectionTitle>Won revenue by rep</OsSectionTitle>
              <BreakdownList
                rows={report.revenueByRep.map(([k, v]) => ({
                  label: k,
                  value: v.value,
                  sub: `${v.count} won`,
                }))}
                formatter={money}
              />
            </OsCard>
          </div>
        </div>
      ) : view === "relationships" ? (
        <OsCard>
          <OsSectionTitle>Contract value by relationship source</OsSectionTitle>
          <BreakdownList
            rows={report.byRelationship.map(([k, v]) => ({
              label: k,
              value: v.value,
              sub: `${v.count} projects attributed`,
            }))}
            formatter={money}
          />
        </OsCard>
      ) : view === "projects" ? (
        <div className="space-y-5">
          <OsCard className="overflow-hidden">
            <OsSectionTitle>Materials by project</OsSectionTitle>
            <p className="mb-4 text-sm text-muted-foreground">
              Current job plans, including completed projects. Values use captured DPG unit rates
              before estimate factors. Missing historical rates are excluded. Actual expenses remain
              in Financials.
            </p>
            <OsTable
              head={[
                "Project",
                "Status",
                "To allocate",
                "Planned value",
                "Allocated value",
                "Used value",
                "Actions",
              ]}
            >
              {report.materialPlans.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.name}
                    {p.unknownRates ? (
                      <p className="text-xs text-accent">
                        {p.unknownRates} unpriced material lines
                      </p>
                    ) : null}
                  </td>
                  <td>{labelize(p.status)}</td>
                  <td>{p.needsAllocation} lines</td>
                  <td>{money(p.plannedValue)}</td>
                  <td>{money(p.allocatedValue)}</td>
                  <td>{money(p.usedValue)}</td>
                  <td>
                    <OsActionLink
                      to="/os/projects/$id"
                      params={{ id: p.id }}
                      search={{ view: "materials" }}
                    >
                      Open materials
                    </OsActionLink>
                  </td>
                </tr>
              ))}
            </OsTable>
            {!report.materialPlans.length ? (
              <OsEmpty message="No project material plans yet." />
            ) : null}
          </OsCard>
          <div className="grid gap-4 lg:grid-cols-2">
            <OsCard>
              <OsSectionTitle>Contract value by status</OsSectionTitle>
              <BreakdownList
                rows={report.projectsByStatus.map(([k, v]) => ({
                  label: labelize(k),
                  value: v.value,
                  sub: `${v.count} projects`,
                }))}
                formatter={money}
              />
            </OsCard>
            <OsCard>
              <OsSectionTitle>Project profitability</OsSectionTitle>
              <p className="mb-3 text-xs text-muted-foreground">
                Lifetime totals include approved contract and cost changes. Profit requires a
                recorded cost for every approved change.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                      <th className="pb-2">Project</th>
                      <th className="pb-2 text-right">Contract</th>
                      <th className="pb-2 text-right">Forecast cost</th>
                      <th className="pb-2 text-right">Margin</th>
                      <th className="pb-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.projectMargins.map((p) => (
                      <tr key={p.code} className="border-t border-[var(--os-border)]">
                        <td className="py-2 pr-3 text-foreground">{p.name}</td>
                        <td className="py-2 text-right text-muted-foreground">{money(p.value)}</td>
                        <td className="py-2 text-right text-muted-foreground">
                          {p.cost === null ? "Cost review needed" : money(p.cost)}
                        </td>
                        <td className="py-2 text-right text-accent">
                          {p.margin === null ? "Unavailable" : `${p.margin}%`}
                        </td>
                        <td className="py-2 pl-3">
                          <OsActionLink
                            to="/os/projects/$id"
                            params={{ id: p.id }}
                            search={{ view: "changes" }}
                          >
                            Review changes
                          </OsActionLink>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </OsCard>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <OsMetric label="Contracted" value={money(report.contracted)} />
            <OsMetric label="Invoiced" value={money(report.invoiced)} />
            <OsMetric label="Collected" value={money(report.collected)} accent />
            <OsMetric label="Outstanding" value={money(report.outstanding)} />
            <OsMetric label="Expenses in selected range" value={money(report.recordedCost)} />
            <OsMetric
              label="Projected gross profit"
              value={report.grossProfit === null ? "Cost review needed" : money(report.grossProfit)}
              hint={
                report.missingCostCount
                  ? `${report.missingCostCount} change-order costs not recorded`
                  : "Lifetime project totals, including approved changes"
              }
            />
          </div>
          <OsCard>
            <p className="mb-3 text-xs text-muted-foreground">
              Contracts and projected profit use lifetime project totals. Recorded expenses and this
              breakdown use the selected date range.
            </p>
            <OsSectionTitle>Expenses by category</OsSectionTitle>
            <BreakdownList
              rows={report.expenseByCategory.map(([k, v]) => ({
                label: k,
                value: v.value,
                sub: `${v.count} entries`,
              }))}
              formatter={money}
            />
          </OsCard>
        </div>
      )}
    </>
  );
}
