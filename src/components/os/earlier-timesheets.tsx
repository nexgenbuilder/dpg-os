import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { payPeriodCsv } from "@/lib/workforce-pay-period";
import { OsButton } from "./os-form";

export function EarlierTimesheets({
  userId,
  projects,
}: {
  userId: string;
  projects: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const entries = useQuery({
    queryKey: ["earlier-timesheets", userId],
    enabled: open,
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase
          .from("timesheet_entries")
          .select(
            "id,work_date,worker_name,project_id,regular_hours,overtime_hours,entry_kind,notes",
            { count: "exact" },
          )
          .order("work_date", { ascending: false })
          .order("id")
          .range(from, to),
      ),
  });
  const projectName = (id: string | null) =>
    id ? (projects.find((p) => p.id === id)?.name ?? "Unavailable") : "Unassigned";
  function download() {
    if (!entries.data || entries.isFetching || entries.error) return;
    const csv = payPeriodCsv([
      ["Date", "Crew member", "Project", "Regular hours", "Overtime hours", "Kind", "Notes"],
      ...entries.data.map((e) => [
        e.work_date,
        e.worker_name,
        projectName(e.project_id),
        e.regular_hours,
        e.overtime_hours,
        e.entry_kind,
        e.notes ?? "",
      ]),
    ]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "DPG-earlier-timesheets.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  }
  return (
    <details className="mt-4 text-sm" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer">Earlier timesheets</summary>
      <p className="my-2">
        Read-only archive. These hours are excluded from current payroll totals.
      </p>
      {open &&
        (entries.error ? (
          <p role="alert">Unable to load earlier timesheets.</p>
        ) : entries.isFetching || !entries.data ? (
          "Loading…"
        ) : !entries.data.length ? (
          "No earlier entries."
        ) : (
          <>
            <OsButton variant="ghost" onClick={download}>
              Export all {entries.data.length} entries (CSV)
            </OsButton>
            <p>Showing the latest {Math.min(100, entries.data.length)} entries</p>
            {entries.data.slice(0, 100).map((e) => (
              <p className="border-b py-2 break-words" key={e.id}>
                {e.work_date} · {e.worker_name} · {projectName(e.project_id)} · {e.entry_kind} ·{" "}
                {e.regular_hours}h regular · {e.overtime_hours}h overtime {e.notes}
              </p>
            ))}
          </>
        ))}
    </details>
  );
}
