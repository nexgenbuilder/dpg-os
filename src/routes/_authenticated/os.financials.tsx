import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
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
  head: () => ({ meta: [{ title: "Financials — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: FinancialsPage,
});

function FinancialsPage() {
  const [tab, setTab] = useState("overview");

  const { data, isLoading } = useQuery({
    queryKey: ["os-financials"],
    queryFn: async () => {
      const [projects, changeOrders, invoices, payments, expenses, contacts] = await Promise.all([
        supabase.from("projects").select("id, project_code, name, contract_value, estimated_cost, status"),
        supabase.from("change_orders").select("project_id, amount, status"),
        supabase.from("invoices").select("*").order("issue_date", { ascending: false }),
        supabase.from("payments").select("*").order("payment_date", { ascending: false }),
        supabase.from("expenses").select("*").order("expense_date", { ascending: false }),
        supabase.from("contacts").select("id, first_name, last_name"),
      ]);
      const projMap = new Map((projects.data ?? []).map((p) => [p.id, p]));
      const people = new Map((contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]));
      return {
        projects: projects.data ?? [],
        changeOrders: changeOrders.data ?? [],
        invoices: invoices.data ?? [],
        payments: payments.data ?? [],
        expenses: expenses.data ?? [],
        projMap,
        people,
      };
    },
  });

  if (isLoading) return <OsEmpty message="Loading financials…" />;

  const approvedCo = (pid: string) =>
    (data?.changeOrders ?? [])
      .filter((c) => c.project_id === pid && c.status === "APPROVED")
      .reduce((s, c) => s + Number(c.amount ?? 0), 0);

  const contracted = (data?.projects ?? []).reduce(
    (s, p) => s + Number(p.contract_value ?? 0) + approvedCo(p.id),
    0,
  );
  const invoiced = (data?.invoices ?? [])
    .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
    .reduce((s, i) => s + Number(i.total ?? 0), 0);
  const collected = (data?.payments ?? []).reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const outstanding = invoiced - collected;
  const expenseTotal = (data?.expenses ?? []).reduce((s, e) => s + Number(e.amount ?? 0), 0);
  const estimatedCost = (data?.projects ?? []).reduce((s, p) => s + Number(p.estimated_cost ?? 0), 0);
  const projectedProfit = contracted - Math.max(estimatedCost, expenseTotal);

  const byCategory = Object.entries(
    (data?.expenses ?? []).reduce<Record<string, number>>((acc, e) => {
      acc[e.category] = (acc[e.category] ?? 0) + Number(e.amount ?? 0);
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxCat = byCategory[0]?.[1] ?? 1;

  const overdue = (data?.invoices ?? []).filter((i) => i.status === "OVERDUE");

  return (
    <>
      <OsPageHeader
        eyebrow="Operations"
        title="Financials"
        subtitle="Operational money movement — contracts, invoices, payments, costs and margin. Not a general ledger."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <OsMetric label="Contracted revenue" value={money(contracted)} accent />
        <OsMetric label="Invoiced" value={money(invoiced)} />
        <OsMetric label="Collected" value={money(collected)} />
        <OsMetric label="Outstanding" value={money(outstanding)} hint={`${overdue.length} overdue`} />
        <OsMetric label="Costs recorded" value={money(expenseTotal)} />
        <OsMetric label="Projected gross profit" value={money(projectedProfit)} />
      </div>

      <OsTabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "invoices", label: "Invoices" },
          { id: "payments", label: "Payments" },
          { id: "expenses", label: "Expenses" },
          { id: "margins", label: "Project margins" },
        ]}
        active={tab}
        onChange={setTab}
      />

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
                  <li key={i.id} className="flex justify-between border-b border-[var(--os-border)] pb-2 last:border-0">
                    <div>
                      <p className="text-sm text-foreground">{i.invoice_number}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.project_id ? data?.projMap.get(i.project_id)?.name : "—"} · due {shortDate(i.due_date)}
                      </p>
                    </div>
                    <span className="text-sm text-accent">{money(Number(i.total ?? 0))}</span>
                  </li>
                ))}
              </ul>
            )}
          </OsCard>
        </div>
      ) : null}

      {tab === "invoices" ? (
        <OsCard className="overflow-x-auto p-0">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Milestone</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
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
                        tone={i.status === "PAID" ? "good" : i.status === "OVERDUE" ? "warn" : "muted"}
                      />
                    </td>
                    <td className="px-4 py-3 text-right text-foreground">{money(Number(i.total ?? 0))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </OsCard>
      ) : null}

      {tab === "payments" ? (
        <OsCard className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(data?.payments ?? []).map((p) => (
                <tr key={p.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-4 py-3 text-foreground">{p.payment_code}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {p.project_id ? data?.projMap.get(p.project_id)?.name ?? "—" : "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{p.method ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{p.reference ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{shortDate(p.payment_date)}</td>
                  <td className="px-4 py-3 text-right text-foreground">{money(Number(p.amount ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </OsCard>
      ) : null}

      {tab === "expenses" ? (
        <OsCard className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(data?.expenses ?? []).map((e) => (
                <tr key={e.id} className="border-b border-[var(--os-border)] last:border-0">
                  <td className="px-4 py-3 text-foreground">{e.vendor}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.category}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {e.project_id ? data?.projMap.get(e.project_id)?.name ?? "—" : "Company"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{shortDate(e.expense_date)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{e.payment_method ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-foreground">{money(Number(e.amount ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </OsCard>
      ) : null}

      {tab === "margins" ? (
        <OsCard className="overflow-x-auto p-0">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3 text-right">Contract</th>
                <th className="px-4 py-3 text-right">Collected</th>
                <th className="px-4 py-3 text-right">Cost to date</th>
                <th className="px-4 py-3 text-right">Projected profit</th>
                <th className="px-4 py-3 text-right">Margin</th>
              </tr>
            </thead>
            <tbody>
              {(data?.projects ?? []).map((p) => {
                const contract = Number(p.contract_value ?? 0) + approvedCo(p.id);
                const paid = (data?.payments ?? [])
                  .filter((x) => x.project_id === p.id)
                  .reduce((s, x) => s + Number(x.amount ?? 0), 0);
                const cost = (data?.expenses ?? [])
                  .filter((x) => x.project_id === p.id)
                  .reduce((s, x) => s + Number(x.amount ?? 0), 0);
                const profit = contract - Math.max(Number(p.estimated_cost ?? 0), cost);
                const marginPct = contract > 0 ? Math.round((profit / contract) * 100) : 0;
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
                    <td className="px-4 py-3 text-right text-muted-foreground">{money(paid)}</td>
                    <td className="px-4 py-3 text-right text-muted-foreground">{money(cost)}</td>
                    <td className="px-4 py-3 text-right text-foreground">{money(profit)}</td>
                    <td className={`px-4 py-3 text-right ${marginPct < 20 ? "text-accent" : "text-muted-foreground"}`}>
                      {marginPct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-4 py-4 text-xs text-muted-foreground">
            Margin uses the higher of estimated cost and recorded costs, so it never overstates profit.
          </p>
        </OsCard>
      ) : null}
    </>
  );
}
