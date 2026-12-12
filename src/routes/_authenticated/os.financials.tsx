import { CompanyReceiptCommand } from "@/components/os/company-receipt-command";
import {
  loadEffectiveExpenseCosts,
  assertExpenseCostCoverage,
} from "@/lib/effective-expense-costs";
import { WorkforcePanel } from "@/components/os/workforce-panel";
import { ReceiptIntake } from "@/components/os/receipt-intake";
import { ExpenseProjectAssignment } from "@/components/os/expense-project-assignment";
import { FinancialExceptionReview } from "@/components/os/financial-exception-review";
import { reconcileInvoices, overdueInvoices } from "@/lib/agent-core/receivables";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { calcProjectPortfolio } from "@/lib/estimating/calc";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { OsFinancialRecordButton } from "@/components/os/os-financial-record";
import { ExpensesPanel } from "@/components/os/expenses-panel";
import { OsActionLink } from "@/components/os/os-actions";
import { OsTable } from "@/components/os/os-form";
import { supabase } from "@/integrations/supabase/client";
import { loadChangeOrderBudgetRows } from "@/lib/project-schema";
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
  OsTabs,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/financials")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): { view?: string } => {
    const view = search["view"];
    return typeof view === "string" &&
      [
        "overview",
        "invoices",
        "payments",
        "expenses",
        "margins",
        "workforce",
        "receipt-command",
      ].includes(view)
      ? { view }
      : {};
  },
  head: () => ({
    meta: [{ title: "Financials — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: FinancialsPage,
});

function FinancialsPage() {
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab = view ?? "overview";
  return (
    <>
      <OsPageHeader eyebrow="Operations" title="Financials" />
      <OsTabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "invoices", label: "Invoices" },
          { id: "payments", label: "Payments" },
          { id: "expenses", label: "Expenses" },
          { id: "receipt-command", label: "Receipt command center" },
          { id: "workforce", label: "Payroll & workforce" },
          { id: "margins", label: "Project margins" },
        ]}
        active={tab}
        onChange={(view) => void navigate({ search: { view } })}
      />

      {tab === "workforce" ? <WorkforcePanel /> : <FinanceReports tab={tab} />}
    </>
  );
}

function FinanceReports({ tab }: { tab: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["os-financials"],
    queryFn: async () => {
      const [projects, changeOrders, invoices, payments, expenses, contacts, effectiveCosts] =
        await Promise.all([
          supabase
            .from("projects")
            .select("id, project_code, name, contract_value, estimated_cost, status"),
          loadChangeOrderBudgetRows(),
          readCompleteRows((from, to) =>
            supabase
              .from("invoices")
              .select("*", { count: "exact" })
              .order("issue_date", { ascending: false })
              .order("id")
              .range(from, to),
          ),
          readCompleteRows((from, to) =>
            supabase
              .from("payments")
              .select("*", { count: "exact" })
              .order("payment_date", { ascending: false })
              .order("id")
              .range(from, to),
          ),
          readCompleteRows((from, to) =>
            supabase
              .from("expenses")
              .select("*", { count: "exact" })
              .eq("approval_status", "approved")
              .order("expense_date", { ascending: false })
              .order("id")
              .range(from, to),
          ),
          supabase.from("contacts").select("id, first_name, last_name"),
          loadEffectiveExpenseCosts(supabase),
        ]);
      for (const result of [projects, contacts]) {
        if (result.error) throw result.error;
      }
      assertExpenseCostCoverage(expenses, effectiveCosts);
      const projMap = new Map((projects.data ?? []).map((p) => [p.id, p]));
      const people = new Map(
        (contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]),
      );
      return {
        projects: projects.data ?? [],
        changeOrders: changeOrders.data,
        schemaReady: changeOrders.schemaReady,
        invoices,
        payments,
        expenses,
        effectiveCosts,
        projMap,
        people,
      };
    },
  });

  if (error)
    return (
      <OsCard>
        <p role="alert">Unable to load financials. {error.message}</p>
      </OsCard>
    );
  if (isLoading) return <OsEmpty message="Loading financials…" />;

  const portfolio = calcProjectPortfolio(
    data?.projects ?? [],
    data?.changeOrders ?? [],
    data?.effectiveCosts ?? [],
  );
  const contracted = portfolio.contracted;
  const ledger = reconcileInvoices(data?.invoices ?? [], data?.payments ?? []);
  const { invoiced, collected, outstanding } = ledger;
  const balanceById = new Map(ledger.issued.map((i) => [i.id, i.balance]));
  const invoiceProject = new Map((data?.invoices ?? []).map((i) => [i.id, i.project_id]));
  const expenseTotal = portfolio.recordedCost;
  const projectedProfit = portfolio.projectedProfit;

  const byCategory = Object.entries(
    (data?.expenses ?? []).reduce<Record<string, number>>((acc, e) => {
      acc[e.category] = (acc[e.category] ?? 0) + Number(e.amount ?? 0);
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxCat = byCategory[0]?.[1] ?? 1;

  const overdue = overdueInvoices(ledger.issued, new Date().toISOString().slice(0, 10));

  return (
    <>
      {tab === "expenses" && (
        <div className="mb-6">
          <ExpensesPanel />
        </div>
      )}

      {!data?.schemaReady ? (
        <OsCard className="mb-5 border-accent/40">
          <p className="text-sm text-muted-foreground">
            Approved change-order cost updates will appear after migrations 0005–0007 are applied.
          </p>
        </OsCard>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <OsMetric label="Contracted revenue" value={money(contracted)} accent />
        <OsMetric label="Invoiced" value={money(invoiced)} />
        <OsMetric label="Collected" value={money(collected)} />
        <OsMetric
          label="Outstanding"
          value={money(outstanding)}
          hint={`${overdue.length} overdue`}
        />
        <OsMetric label="Costs recorded" value={money(expenseTotal)} />
        <OsMetric
          label="Projected gross profit"
          value={projectedProfit === null ? "Cost review needed" : money(projectedProfit)}
          hint={
            portfolio.missingCostCount
              ? `${portfolio.missingCostCount} change-order costs not recorded`
              : "Includes approved changes"
          }
        />
      </div>

      {tab === "receipt-command" ? <CompanyReceiptCommand /> : null}
      {tab === "overview" ? <FinancialExceptionReview /> : null}

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <OsCard>
            <OsSectionTitle>Costs by category</OsSectionTitle>
            <div className="space-y-3">
              {byCategory.map(([cat, amount]) => (
                <div key={cat}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-foreground">{cat}</span>
                    <span className="text-muted-foreground">{money(amount)}</span>
                  </div>
                  <OsBar value={amount} max={maxCat} />
                </div>
              ))}
            </div>
            {byCategory.length === 0 ? <OsEmpty message="No costs recorded." /> : null}
          </OsCard>
          <OsCard>
            <OsSectionTitle>Needs attention</OsSectionTitle>
            {overdue.length === 0 ? (
              <p className="text-sm text-muted-foreground">No overdue invoices.</p>
            ) : (
              <ul className="space-y-3">
                {overdue.map((i) => (
                  <li
                    key={i.id}
                    className="flex justify-between border-b border-[var(--os-border)] pb-2 last:border-0"
                  >
                    <div>
                      <p className="text-sm text-foreground">{i.invoice_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.project_id ? data?.projMap.get(i.project_id)?.name : "—"} · due{" "}
                        {shortDate(i.due_date)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm text-accent">{money(i.balance)}</span>
                      <OsFinancialRecordButton kind="invoices" id={i.id} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </OsCard>
        </div>
      ) : null}

      {tab === "invoices" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable
            head={[
              "Invoice",
              "Project",
              "Milestone",
              "Issued",
              "Due",
              "Status",
              "Total",
              "Balance",
              "Actions",
            ]}
          >
            {(data?.invoices ?? []).map((i) => {
              const proj = i.project_id ? data?.projMap.get(i.project_id) : null;
              return (
                <tr key={i.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-4 py-3 text-foreground">{i.invoice_number}</td>
                  <td className="px-4 py-3">
                    {proj ? (
                      <Link
                        to="/os/projects/$id"
                        params={{ id: proj.id }}
                        className="text-muted-foreground hover:text-accent"
                      >
                        {proj.name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{i.milestone ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{shortDate(i.issue_date)}</td>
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
                  <td className="px-4 py-3 text-right text-foreground">
                    {balanceById.has(i.id) ? money(balanceById.get(i.id)!) : "—"}
                  </td>
                  <td>
                    <OsFinancialRecordButton kind="invoices" id={i.id} />
                  </td>
                </tr>
              );
            })}
          </OsTable>
        </OsCard>
      ) : null}

      {tab === "payments" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable
            head={["Payment", "Project", "Method", "Reference", "Date", "Amount", "Actions"]}
          >
            {(data?.payments ?? []).map((p) => (
              <tr key={p.id} className="border-b border-[var(--os-border)] last:border-0">
                <td className="px-4 py-3 text-foreground">{p.payment_code}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {p.project_id ? (data?.projMap.get(p.project_id)?.name ?? "—") : "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{p.method ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{p.reference ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{shortDate(p.payment_date)}</td>
                <td className="px-4 py-3 text-right text-foreground">
                  {money(Number(p.amount ?? 0))}
                </td>
                <td>
                  <OsFinancialRecordButton kind="payments" id={p.id} />
                </td>
              </tr>
            ))}
          </OsTable>
        </OsCard>
      ) : null}

      {tab === "expenses" ? <ReceiptIntake /> : null}

      {tab === "expenses" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable head={["Vendor", "Category", "Project", "Date", "Method", "Amount", "Actions"]}>
            {(data?.expenses ?? []).map((e) => (
              <tr key={e.id} className="border-b border-[var(--os-border)] last:border-0">
                <td className="px-4 py-3 text-foreground">{e.vendor}</td>
                <td className="px-4 py-3 text-muted-foreground">{e.category}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {data?.effectiveCosts.some(
                    (c) => c.expense_id === e.id && c.allocation_revision > 0,
                  )
                    ? data.effectiveCosts
                        .filter((c) => c.expense_id === e.id)
                        .map((c) => (
                          <div key={c.id}>
                            {c.project_id
                              ? (data.projMap.get(c.project_id)?.name ?? "Unavailable project")
                              : "Company"}{" "}
                            · {money(c.amount)}
                          </div>
                        ))
                    : e.project_id
                      ? (data?.projMap.get(e.project_id)?.name ?? "—")
                      : "Company"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{shortDate(e.expense_date)}</td>
                <td className="px-4 py-3 text-muted-foreground">{e.payment_method ?? "—"}</td>
                <td className="px-4 py-3 text-right text-foreground">
                  {money(Number(e.amount ?? 0))}
                </td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <OsFinancialRecordButton kind="expenses" id={e.id} />
                    {!data?.effectiveCosts.some(
                      (c) => c.expense_id === e.id && c.allocation_revision > 0,
                    ) && (
                      <ExpenseProjectAssignment expenseId={e.id} currentProject={e.project_id} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </OsTable>
        </OsCard>
      ) : null}

      {tab === "margins" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable
            head={[
              "Project",
              "Contract",
              "Current cost budget",
              "Collected",
              "Cost to date",
              "Projected profit",
              "Margin",
              "Actions",
            ]}
          >
            {(data?.projects ?? []).map((p) => {
              const summary = portfolio.rows.find((r) => r.projectId === p.id)!;
              const contract = summary.currentContract;
              const paid = (data?.payments ?? [])
                .filter(
                  (x) => (x.invoice_id ? invoiceProject.get(x.invoice_id) : x.project_id) === p.id,
                )
                .reduce((s, x) => s + Number(x.amount ?? 0), 0);
              const cost = summary.recordedCost;
              const profit = summary.projectedProfit;
              const marginPct = summary.marginPercent;
              return (
                <tr key={p.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-4 py-3">
                    <Link
                      to="/os/projects/$id"
                      params={{ id: p.id }}
                      className="text-foreground hover:text-accent"
                    >
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{p.project_code}</p>
                  </td>
                  <td className="px-4 py-3 text-right text-foreground">{money(contract)}</td>
                  <td className="px-4 py-3 text-right text-muted-foreground">
                    {summary.currentCostBudget === null
                      ? "Cost review needed"
                      : money(summary.currentCostBudget)}
                  </td>
                  <td className="px-4 py-3 text-right text-muted-foreground">{money(paid)}</td>
                  <td className="px-4 py-3 text-right text-muted-foreground">{money(cost)}</td>
                  <td className="px-4 py-3 text-right text-foreground">
                    {profit === null ? "Cost review needed" : money(profit)}
                  </td>
                  <td
                    className={`px-4 py-3 text-right ${marginPct !== null && marginPct < 20 ? "text-accent" : "text-muted-foreground"}`}
                  >
                    {marginPct === null ? "Unavailable" : `${marginPct}%`}
                  </td>
                  <td>
                    <OsActionLink
                      to="/os/projects/$id"
                      params={{ id: p.id }}
                      search={{ view: "changes" }}
                    >
                      Review change orders
                    </OsActionLink>
                  </td>
                </tr>
              );
            })}
          </OsTable>
          <p className="px-4 py-4 text-xs text-muted-foreground">
            Projected profit uses the higher of each project’s current cost budget and recorded
            expenses. Approved changes are included. Profit is unavailable while an approved change
            has no recorded cost.
          </p>
        </OsCard>
      ) : null}
    </>
  );
}
