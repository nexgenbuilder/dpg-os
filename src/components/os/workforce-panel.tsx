import { EarlierTimesheets } from "./earlier-timesheets";
import { projectLaborIntelligence } from "@/lib/project-labor-intelligence";
import { WorkforceHoursAgentReview } from "./workforce-hours-agent-review";
import { WorkforceAgentReview } from "./workforce-agent-review";
import { WorkforcePayPeriod } from "./workforce-pay-period";
import { WorkforceDayEditor } from "./workforce-day-editor";
import { currentDaySummary, costRows, type CurrentDay } from "@/lib/workforce-allocations";
import { WorkforceWeek } from "./workforce-week";
import type { Tables } from "@/lib/release-schema";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/release-client";
import { useCanWrite } from "@/lib/os-permissions";
import { useOsSession } from "@/lib/os-session";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { loadExpenseProjects } from "@/lib/expense-attribution";
import { loadOriginalProjectBudget } from "@/lib/project-schema";
import { buildEstimateInput, type ScopeRow, type FactorAppRow } from "@/lib/estimating/input";
import type { EstimateCostLineRow } from "@/lib/estimating/data";
import { calcEstimate } from "@/lib/estimating/calc";
import { hourlyCostPreview, hoursToMinutes, workforceCost } from "@/lib/workforce-cost";
import { OsCard, OsSectionTitle, OsMetric, money } from "./os-ui";
import { OsButton, OsInput, OsSelect, OsTable } from "./os-form";
const dollars = (c: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(c / 100);
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const hours = (m: number) => (m / 60).toFixed(2);
export function WorkforcePanel() {
  const permission = useCanWrite("finance"),
    { data: session } = useOsSession(),
    qc = useQueryClient(),
    enabled = permission.data === true && !!session?.userId;
  const [date, setDate] = useState(today),
    [project, setProject] = useState("company"),
    [duration, setDuration] = useState("8"),
    [selected, setSelected] = useState<string[]>([]),
    [confirmIds, setConfirmIds] = useState<string[]>([]);
  const [actual, setActual] = useState("8"),
    [name, setName] = useState(""),
    [rate, setRate] = useState(""),
    [burden, setBurden] = useState("0");
  const [notice, setNotice] = useState("");
  const [editDay, setEditDay] = useState<CurrentDay | null>(null);
  const [editing, setEditing] = useState<Tables<"workforce_employees"> | null>(null);
  const roster = useQuery({
    queryKey: ["workforce-roster", session?.userId],
    enabled,
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase
          .from("workforce_employees")
          .select("*", { count: "exact" })
          .order("full_name")
          .order("id")
          .range(from, to),
      ),
  });
  const projects = useQuery({
    queryKey: ["expense-projects", session?.userId],
    enabled,
    queryFn: () => loadExpenseProjects(supabase),
  });
  const days = useQuery({
    queryKey: ["workforce-days", session?.userId, date],
    enabled,
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase
          .from("workforce_current_days")
          .select("*", { count: "exact" })
          .eq("work_date", date)
          .order("id")
          .range(from, to),
      ),
  });
  const projectCosts = useQuery({
    queryKey: ["workforce-project-cost", session?.userId, project],
    enabled: enabled && project !== "company",
    queryFn: async () => {
      const [rows, budget] = await Promise.all([
        readCompleteRows((from, to) =>
          supabase
            .from("workforce_current_allocations")
            .select("*", { count: "exact" })
            .eq("project_id", project)
            .order("id")
            .range(from, to),
        ),
        loadOriginalProjectBudget(project),
      ]);
      let original: number | null = null;
      if (budget.data) {
        const s = budget.data.snapshot as unknown as {
          scopes: ScopeRow[];
          lines: EstimateCostLineRow[];
          factors: FactorAppRow[];
        };
        original = calcEstimate(
          buildEstimateInput(s.scopes, s.lines, s.factors, Number(budget.data.selling_price)),
        ).byCategory.LABOR;
      }
      return projectLaborIntelligence(project, rows, original);
    },
  });
  const refresh = () => {
    for (const k of [
      "workforce-roster",
      "workforce-days",
      "workforce-week",
      "site-agenda",
      "workforce-project-cost",
      "workforce-pay-period",
    ])
      void qc.invalidateQueries({ queryKey: [k] });
  };
  const preview = hourlyCostPreview(rate, burden);
  const add = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !preview)
        throw Error("Enter an employee name, hourly wage and employer costs between 0 and 100%.");
      const { cents, bps } = preview;
      const payload = { full_name: name.trim(), hourly_rate_cents: cents, burden_bps: bps };
      const r = editing
        ? await supabase
            .from("workforce_employees")
            .update(payload)
            .eq("id", editing.id)
            .eq("full_name", editing.full_name)
            .eq("hourly_rate_cents", editing.hourly_rate_cents)
            .eq("burden_bps", editing.burden_bps)
            .eq("is_active", editing.is_active)
            .select("id")
            .maybeSingle()
        : await supabase.from("workforce_employees").insert(payload).select("id").single();
      if (r.error) throw r.error;
      if (!r.data) throw Error("Employee changed; refresh and review before saving.");
    },
    onSuccess: () => {
      setName("");
      setRate("");
      setBurden("0");
      setEditing(null);
      setNotice("Employee saved. Existing assignment rates are unchanged.");
      refresh();
    },
  });
  const status = useMutation({
    mutationFn: async (e: Tables<"workforce_employees">) => {
      const r = await supabase
        .from("workforce_employees")
        .update({ is_active: !e.is_active })
        .eq("id", e.id)
        .eq("is_active", e.is_active)
        .select("id")
        .maybeSingle();
      if (r.error) throw r.error;
      if (!r.data) throw Error("Employee status changed; refresh.");
    },
    onSuccess: () => {
      setSelected([]);
      setNotice("Employee status saved. Existing assignments retained.");
      refresh();
    },
  });
  const schedule = useMutation({
    mutationFn: async () => {
      const r = await supabase.rpc("schedule_workforce_day", {
        _employees: selected,
        _date: date,
        _project_id: project === "company" ? null : project,
        _minutes: hoursToMinutes(duration),
      });
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      setSelected([]);
      setNotice("Assignments saved.");
      refresh();
    },
  });
  const confirm = useMutation({
    mutationFn: async (minutes: number | null) => {
      if (!confirmIds.length || confirmIds.some((id) => !pending.some((d) => d.id === id)))
        throw Error("Selection changed; review pending days.");
      const r = await supabase.rpc("confirm_workforce_days", {
        _ids: confirmIds,
        _minutes: minutes,
      });
      if (r.error) throw r.error;
    },
    onSuccess: () => {
      setConfirmIds([]);
      setNotice("Actual hours confirmed.");
      refresh();
    },
  });
  const busy = add.isPending || status.isPending || schedule.isPending || confirm.isPending;
  const assigned = new Set(days.data?.map((d) => d.employee_id) ?? []),
    available = (roster.data ?? []).filter((e) => e.is_active && !assigned.has(e.id));
  const currentDays = (days.data ?? []).map(currentDaySummary);
  const pending = currentDays.filter((d) => d.revision === 0 && d.actual_minutes === null);
  const summary = days.data ? workforceCost(costRows(days.data)) : null;
  if (permission.isLoading) return <OsCard>Checking workforce access…</OsCard>;
  if (!enabled)
    return (
      <OsCard>
        Workforce compensation and time confirmation require finance management permission.
      </OsCard>
    );
  if (roster.error || days.error || projects.error)
    return (
      <OsCard>
        <p role="alert">
          Workforce records unavailable. Verify workforce migrations 0052–0054 and permissions; no
          totals are shown.
        </p>
        <OsButton onClick={refresh}>Retry</OsButton>
      </OsCard>
    );
  const toggle = (ids: string[], id: string) =>
    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  return (
    <div className="space-y-4">
      {roster.data && projects.data && session?.userId && (
        <WorkforceWeek
          userId={session.userId}
          anchor={date}
          roster={roster.data}
          projects={projects.data}
          onDay={(d) => {
            document.getElementById("daily-crew-hours")?.scrollIntoView({ block: "start" });
            setDate(d);
            setSelected([]);
            setConfirmIds([]);
            setEditDay(null);
          }}
        />
      )}
      <OsCard>
        <OsSectionTitle>Payroll & workforce</OsSectionTitle>
        <p className="text-sm text-muted-foreground">
          Schedule crews and confirm hours here. Employer costs add to the project estimate only.
          Include employer-paid taxes and workers’ comp once. Leave at 0% if unknown. Employee
          withholding and payments are handled separately.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <OsInput label="Employee name" value={name} onChange={(e) => setName(e.target.value)} />
          <OsInput
            label="Hourly wage (USD)"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            inputMode="decimal"
          />
          <OsInput
            label="Employer costs (%)"
            value={burden}
            onChange={(e) => setBurden(e.target.value)}
            inputMode="decimal"
          />
          <div className="self-end">
            <OsButton disabled={busy || !name.trim() || !preview} onClick={() => add.mutate()}>
              {editing ? "Save employee" : "Add employee"}
            </OsButton>
            {editing && (
              <OsButton
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEditing(null);
                  setName("");
                  setRate("");
                  setBurden("0");
                  add.reset();
                }}
              >
                Cancel edit
              </OsButton>
            )}
          </div>
        </div>
        <p aria-live="polite" className="mt-3 text-sm">
          {preview ? (
            <>
              Estimated project cost <strong>{dollars(preview.total)}/hr</strong> ·{" "}
              {dollars(preview.cents)} wage + {dollars(preview.extra)} employer costs
            </>
          ) : rate ? (
            "Enter a valid wage and 0–100% employer costs with up to two decimal places."
          ) : null}
        </p>
        <div className="mt-4">
          <OsTable head={["Employee", "Hourly wage", "Employer costs", "Status", "Actions"]}>
            {(roster.data ?? []).map((e) => (
              <tr key={e.id}>
                <td>{e.full_name}</td>
                <td>{dollars(e.hourly_rate_cents)}</td>
                <td>{(e.burden_bps / 100).toFixed(2)}%</td>
                <td>{e.is_active ? "Active" : "Inactive"}</td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <OsButton
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        add.reset();
                        setEditing(e);
                        setName(e.full_name);
                        setRate((e.hourly_rate_cents / 100).toFixed(2));
                        setBurden((e.burden_bps / 100).toFixed(2));
                      }}
                    >
                      Edit
                    </OsButton>
                    <OsButton
                      variant="ghost"
                      disabled={busy || !!editing}
                      onClick={() => {
                        if (
                          window.confirm(
                            e.is_active
                              ? "Deactivate employee? Existing assignments remain and may still be confirmed."
                              : "Reactivate employee?",
                          )
                        )
                          status.mutate(e);
                      }}
                    >
                      {e.is_active ? "Deactivate" : "Reactivate"}
                    </OsButton>
                  </div>
                </td>
              </tr>
            ))}
          </OsTable>
        </div>
        {projects.data && session?.userId && (
          <EarlierTimesheets projects={projects.data} userId={session.userId} />
        )}
      </OsCard>
      {roster.data && projects.data && session?.userId && (
        <WorkforcePayPeriod
          userId={session.userId}
          today={today()}
          roster={roster.data}
          projects={projects.data}
          onDay={(d) => {
            setDate(d);
            setSelected([]);
            setConfirmIds([]);
            setEditDay(null);
          }}
        />
      )}
      {roster.data && projects.data && session?.userId && (
        <WorkforceHoursAgentReview
          roster={roster.data}
          projects={projects.data}
          onSaved={refresh}
        />
      )}
      {roster.data && projects.data && session?.userId && (
        <WorkforceAgentReview roster={roster.data} projects={projects.data} onSaved={refresh} />
      )}
      <OsCard>
        <div id="daily-crew-hours" className="scroll-mt-24" />
        <OsSectionTitle>Schedule employees</OsSectionTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          <OsInput
            label="Work date"
            type="date"
            value={date}
            disabled={busy}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
              setSelected([]);
              setConfirmIds([]);
            }}
          />
          <OsSelect
            label="Project assignment"
            value={project}
            disabled={busy}
            onChange={(e) => setProject(e.target.value)}
          >
            <option value="company">Company / overhead</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.project_code} · {p.name}
              </option>
            ))}
          </OsSelect>
          <OsInput
            label="Scheduled hours"
            value={duration}
            disabled={busy}
            onChange={(e) => setDuration(e.target.value)}
          />
        </div>
        <div className="my-3 flex gap-3">
          <OsButton
            variant="ghost"
            disabled={busy || !available.length}
            onClick={() => setSelected(available.slice(0, 100).map((e) => e.id))}
          >
            Select available (up to 100)
          </OsButton>
          <OsButton variant="ghost" disabled={busy} onClick={() => setSelected([])}>
            Clear
          </OsButton>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {available.map((e) => (
            <label key={e.id} className="flex items-center gap-2 rounded border p-2 text-sm">
              <input
                type="checkbox"
                disabled={busy || (!selected.includes(e.id) && selected.length >= 100)}
                checked={selected.includes(e.id)}
                onChange={() => setSelected((s) => toggle(s, e.id))}
              />
              {e.full_name}
              <span className="ml-auto text-muted-foreground">
                {dollars(e.hourly_rate_cents)}/hr
              </span>
            </label>
          ))}
        </div>
        <p className="my-3 text-xs text-muted-foreground">
          Create the initial workday, then use Review / revise to split projects, change allocations
          or cancel. A canceled day can be reopened through its revision editor.
        </p>
        <OsButton
          disabled={
            busy ||
            !selected.length ||
            !date ||
            !days.data ||
            !roster.data ||
            !projects.data ||
            selected.some((id) => !available.some((e) => e.id === id))
          }
          onClick={() => schedule.mutate()}
        >
          Schedule {selected.length} employee(s)
        </OsButton>
      </OsCard>
      {summary && (
        <div className="grid gap-3 sm:grid-cols-4">
          <OsMetric label="Scheduled hours" value={hours(summary.scheduledMinutes)} />
          <OsMetric label="Confirmed hours" value={hours(summary.actualMinutes)} />
          <OsMetric label="Unconfirmed hours" value={hours(summary.pendingMinutes)} />
          <OsMetric label="Estimated confirmed wages" value={dollars(summary.actualCents)} />
        </div>
      )}
      <OsCard>
        <OsSectionTitle>Daily hours and confirmation</OsSectionTitle>
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <OsButton
            variant="ghost"
            disabled={busy || date > today()}
            onClick={() => setConfirmIds(pending.slice(0, 100).map((d) => d.id))}
          >
            Select pending
          </OsButton>
          <OsButton variant="ghost" disabled={busy} onClick={() => setConfirmIds([])}>
            Clear
          </OsButton>
          <OsButton
            disabled={busy || !confirmIds.length || date > today()}
            onClick={() => {
              if (window.confirm("Confirm each selected employee worked their scheduled hours?"))
                confirm.mutate(null);
            }}
          >
            Confirm scheduled hours
          </OsButton>
          <OsInput
            label="Actual hours for selected"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
          />
          <OsButton
            disabled={busy || !confirmIds.length || date > today()}
            onClick={() => {
              try {
                const m = hoursToMinutes(actual, true);
                if (window.confirm("Confirm actual hours for selected assignments?"))
                  confirm.mutate(m);
              } catch (e) {
                setNotice(e instanceof Error ? e.message : "Invalid hours.");
              }
            }}
          >
            Confirm actual (0 = absent)
          </OsButton>
        </div>
        <OsTable
          head={[
            "Select",
            "Employee",
            "Project allocations",
            "Scheduled",
            "Actual",
            "Estimated wage",
            "Actions",
          ]}
        >
          {currentDays.map((d) => (
            <tr key={d.id}>
              <td>
                <input
                  aria-label="Select assignment"
                  type="checkbox"
                  disabled={
                    busy ||
                    d.revision !== 0 ||
                    d.actual_minutes !== null ||
                    date > today() ||
                    (!confirmIds.includes(d.id) && confirmIds.length >= 100)
                  }
                  checked={confirmIds.includes(d.id)}
                  onChange={() => setConfirmIds((s) => toggle(s, d.id))}
                />
              </td>
              <td>{roster.data?.find((e) => e.id === d.employee_id)?.full_name ?? "Employee"}</td>
              <td>
                {d.cancelled
                  ? "Canceled"
                  : d.allocations.map((a, i) => (
                      <p key={i}>
                        {a.project_id
                          ? (projects.data?.find((p) => p.id === a.project_id)?.name ?? "Project")
                          : "Company"}{" "}
                        · {hours(a.scheduled_minutes)}h
                      </p>
                    ))}
              </td>
              <td>{hours(d.scheduled_minutes)}</td>
              <td>{d.actual_minutes === null ? "Pending" : hours(d.actual_minutes)}</td>
              <td>
                {d.actual_minutes === null
                  ? "—"
                  : dollars(workforceCost(costRows([d])).actualCents)}
              </td>
              <td>
                <OsButton
                  variant="ghost"
                  disabled={busy || !projects.data}
                  onClick={() => {
                    setConfirmIds([]);
                    setEditDay(d);
                  }}
                >
                  Review / revise
                </OsButton>
              </td>
            </tr>
          ))}
        </OsTable>
        <p className="mt-2 text-xs text-muted-foreground">
          Bulk confirmation applies to original, unrevised days. Use Review / revise for split days,
          cancellations and corrected actual minutes. Prior revisions and original rate are
          preserved.
        </p>
      </OsCard>
      {editDay && projects.data && (
        <WorkforceDayEditor
          key={editDay.id + ":" + editDay.revision}
          day={editDay}
          employee={roster.data?.find((e) => e.id === editDay.employee_id)?.full_name ?? "Employee"}
          projects={projects.data}
          today={today()}
          onClose={() => setEditDay(null)}
        />
      )}
      {project !== "company" && (
        <OsCard>
          <OsSectionTitle>Project labor tracking · all recorded dates</OsSectionTitle>
          {projectCosts.error ? (
            <p role="alert">Project labor comparison unavailable.</p>
          ) : projectCosts.data ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <OsMetric
                  label="Original accepted labor budget"
                  value={
                    projectCosts.data.original_labor_budget_cents === null
                      ? "Not recorded"
                      : dollars(projectCosts.data.original_labor_budget_cents)
                  }
                />
                <OsMetric
                  label="Confirmed loaded labor estimate"
                  value={dollars(projectCosts.data.confirmed_loaded_cents)}
                />
                <OsMetric
                  label="Unconfirmed scheduled labor"
                  value={dollars(projectCosts.data.pending_loaded_cents)}
                />
                <OsMetric
                  label="Tracked cost including pending"
                  value={dollars(projectCosts.data.tracked_commitment_cents)}
                />
                <OsMetric
                  label="Baseline less confirmed"
                  value={
                    projectCosts.data.remaining_after_confirmed_cents === null
                      ? "Not available"
                      : dollars(projectCosts.data.remaining_after_confirmed_cents)
                  }
                />
                <OsMetric
                  label="Baseline less tracked cost"
                  value={
                    projectCosts.data.remaining_after_tracked_cents === null
                      ? "Not available"
                      : dollars(projectCosts.data.remaining_after_tracked_cents)
                  }
                />
              </div>
              {["confirmed_above_baseline", "tracked_above_baseline"].includes(
                projectCosts.data.baseline_status,
              ) && (
                <p role="status" className="mt-3 text-sm text-destructive">
                  Tracked labor exceeds the original accepted labor category. Review schedule, scope
                  changes and recorded hours.
                </p>
              )}
            </>
          ) : (
            <p>Loading project labor…</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Original estimating LABOR category only. Confirmed actual cost plus pending scheduled
            cost; not a full cost-to-complete forecast. Excludes approved changes, unentered labor,
            subcontract costs, overtime, scope/project factors and posted expenses.
          </p>
        </OsCard>
      )}
      {notice && <p role="status">{notice}</p>}
      {[add.error, status.error, schedule.error, confirm.error].filter(Boolean).map((e, i) => (
        <p key={i} role="alert" className="text-sm text-destructive">
          {e?.message}
        </p>
      ))}
    </div>
  );
}
