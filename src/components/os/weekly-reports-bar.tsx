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
  const [projects, invoices, expenses, timesheets, workOrders, estimates] = await Promise.all([
    supabase.from("projects").select("id, project_code, name, status, contract_value").limit(200),
    supabase.from("invoices").select("id, invoice_number, status, total, due_date").limit(200),
    supabase.from("expenses").select("id, vendor, expense_date, amount, category, approval_status, is_recurring").limit(200),
    supabase.from("timesheet_entries").select("id, worker_name, work_date, regular_hours, overtime_hours, notes").limit(300),
    supabase.from("work_orders").select("id, work_order_number, title, status, due_date").limit(200),
    supabase.from("estimates").select("id, estimate_code, name, updated_at").eq("is_archived", false).limit(200),
  ]);
  return {
    generated_at: new Date().toISOString(),
    projects: projects.data ?? [],
    invoices: invoices.data ?? [],
    expenses: expenses.data ?? [],
    timesheets: timesheets.data ?? [],
    work_orders: workOrders.data ?? [],
    estimates: estimates.data ?? [],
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
      const start = new Date(end.getTime() - 7 * 86400_000);
      const summary = {
        projects_count: bundle.projects.length,
        invoices_total: bundle.invoices.reduce((s, i) => s + Number(i.total ?? 0), 0),
        expenses_total: bundle.expenses.reduce((s, e) => s + Number(e.amount ?? 0), 0),
        payroll_hours: bundle.timesheets.reduce((s, t) => s + Number(t.regular_hours ?? 0) + Number(t.overtime_hours ?? 0), 0),
        work_orders_count: bundle.work_orders.length,
      };
      const { error } = await supabase.from("report_runs").insert({
        report_kind: "end_of_week",
        period_start: start.toISOString().slice(0, 10),
        period_end: end.toISOString().slice(0, 10),
        summary,
        generated_by: userId,
      });
      if (error) throw new Error(error.message);
      return { bundle, summary };
    },
    onSuccess: ({ bundle }) => {
      downloadJson(`dpg-end-of-week-report-${new Date().toISOString().slice(0, 10)}.json`, bundle);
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