import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { reconcileInvoices } from "@/lib/agent-core/receivables";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";

import { OsCard } from "./os-ui";

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function collectAllReports() {
  const [projects, invoices, expenses, timesheets, workOrders, estimates, payments] = await Promise.all([
    readCompleteRows((from,to) => supabase.from("projects").select("id, created_at, project_code, name, status, contract_value", {count:"exact"}).order("id").range(from,to)),
    readCompleteRows((from,to) => supabase.from("invoices").select("id, issue_date, invoice_number, status, total, due_date", {count:"exact"}).order("id").range(from,to)),
    readCompleteRows((from,to) => supabase.from("expenses").select("id, vendor, expense_date, amount, category, approval_status, is_recurring", {count:"exact"}).order("id").range(from,to)),
    readCompleteRows((from,to) => supabase.from("timesheet_entries").select("id, entry_kind, corrects_entry_id, worker_name, work_date, regular_hours, overtime_hours, notes", {count:"exact"}).order("id").range(from,to)),
    readCompleteRows((from,to) => supabase.from("work_orders").select("id, created_at, work_order_number, title, status, due_date", {count:"exact"}).order("id").range(from,to)),
    readCompleteRows((from,to) => supabase.from("estimates").select("id, estimate_code, name, updated_at", {count:"exact"}).eq("is_archived", false).order("id").range(from,to)),
    readCompleteRows((from,to) => supabase.from("payments").select("id,invoice_id,amount,payment_date",{count:"exact"}).order("id").range(from,to)),
  ]);
  return {
    generated_at: new Date().toISOString(),
    projects: projects,
    invoices: invoices,
    expenses: expenses,
    timesheets: timesheets,
    work_orders: workOrders,
    estimates, payments,
  };
}

export function WeeklyReportsBar() {
  const session = useOsSession();
  const userId = session.data?.userId ?? null;
  const qc = useQueryClient();

  const runs = useQuery({
    queryKey: ["os", "report_runs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_runs")
        .select("id, report_kind, period_start, period_end, summary, created_at")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const generateWeekly = useMutation({
    mutationFn: async () => {
      const bundle = await collectAllReports();
      const end = new Date();
      const start = new Date(end.getTime() - 6 * 86400_000);
      const first = start.toISOString().slice(0,10), last = end.toISOString().slice(0,10);
      const withinWeek = (day: string) => day.slice(0,10) >= first && day.slice(0,10) <= last;
      const replaced = new Set(bundle.timesheets.map(row => row.corrects_entry_id).filter(Boolean));
      const timesheets = bundle.timesheets.filter(row => withinWeek(row.work_date) && !replaced.has(row.id));
      const unlinked = bundle.timesheets.filter(row => withinWeek(row.work_date) && row.entry_kind === "correction" && !row.corrects_entry_id);
      const summary = {
        projects_count: bundle.projects.filter(row => withinWeek(row.created_at)).length,
        invoices_total: reconcileInvoices(bundle.invoices.filter(row => withinWeek(row.issue_date)), []).invoiced,
        payments_received: reconcileInvoices([], bundle.payments.filter(row => withinWeek(row.payment_date))).collected,
        expenses_total: bundle.expenses.filter(row => row.approval_status === "approved" && withinWeek(row.expense_date))
          .reduce((sum,row) => sum + Math.round(row.amount * 100), 0) / 100,
        payroll_hours: unlinked.length ? null : timesheets.reduce((sum,row) => sum + row.regular_hours + row.overtime_hours, 0),
        unlinked_timesheet_corrections: unlinked.length,
        work_orders_count: bundle.work_orders.filter(row => withinWeek(row.created_at)).length,
      };
      const { error } = await supabase.from("report_runs").insert({
        report_kind: "weekly_bundle",
        period_start: start.toISOString().slice(0, 10),
        period_end: end.toISOString().slice(0, 10),
        summary,
        generated_by: userId,
      });
      if (error) throw new Error(error.message);
      return { bundle, summary };
    },
    onSuccess: ({ bundle, summary }) => {
      downloadJson(`dpg-end-of-week-report-${new Date().toISOString().slice(0, 10)}.json`, { ...bundle, summary });
      toast.success("End-of-week report generated and downloaded");
      void qc.invalidateQueries({ queryKey: ["os", "report_runs"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const exportAll = useMutation({
    mutationFn: collectAllReports,
    onSuccess: (bundle) => {
      downloadJson(`dpg-all-reports-${new Date().toISOString().slice(0, 10)}.json`, bundle);
      toast.success("All reports exported");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <OsCard className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg text-foreground">All Reports Export & End-of-Week Summary</h2>
          <p className="text-xs text-muted-foreground">
            Export payroll, project summaries, financials, expenses, estimates, and work orders at any time or save a weekly snapshot.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={exportAll.isPending} onClick={() => exportAll.mutate()} className="gap-1.5">
            {exportAll.isPending ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Export all reports
          </Button>
          <Button disabled={generateWeekly.isPending} onClick={() => generateWeekly.mutate()} className="gap-1.5">
            {generateWeekly.isPending ? <Loader2 className="size-4 animate-spin" /> : <CalendarCheck2 className="size-4" />}
            Generate End-of-Week Report
          </Button>
        </div>
      </div>

      {(runs.data ?? []).length > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-[var(--os-border)] pt-3">
          {(runs.data ?? []).slice(0, 4).map((r) => (
            <div key={r.id} className="rounded-md border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-1.5 text-xs">
              <span className="font-medium text-foreground">Week ending {r.period_end ?? r.created_at.slice(0, 10)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </OsCard>
  );
}