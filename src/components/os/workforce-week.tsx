import { SiteAgenda } from "./site-agenda";
import { dayEntries } from "@/lib/site-agenda";
import { CrewSiteMap } from "./crew-site-map";
import { SavedCrews } from "./saved-crews";
import { Link } from "@tanstack/react-router";
import { calendarDates, changeMonth, crewDay } from "@/lib/crew-calendar";
import { currentDaySummary, costRows } from "@/lib/workforce-allocations";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Tables } from "@/lib/release-schema";
import { supabase } from "@/lib/release-client";
import { readCompleteRows } from "@/lib/agent-core/complete-rows";
import { weekDates, shiftWorkDate, scheduleConflicts } from "@/lib/workforce-week";
import { workforceCost, hoursToMinutes } from "@/lib/workforce-cost";
import { OsCard, OsSectionTitle, OsMetric } from "./os-ui";
import { OsButton, OsInput, OsSelect } from "./os-form";
type Props = {
  userId: string;
  anchor: string;
  roster: Tables<"workforce_employees">[];
  projects: { id: string; name: string; project_code: string }[];
  onDay: (date: string) => void;
};
const money = (c: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(c / 100);
const h = (m: number) => (m / 60).toFixed(2);
const toggle = (ids: string[], id: string) =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function WorkforceWeek({ userId, anchor, roster, projects, onDay }: Props) {
  const qc = useQueryClient();
  const [focus, setFocus] = useState(anchor),
    [month, setMonth] = useState(false);
  const [employees, setEmployees] = useState<string[]>([]),
    [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [project, setProject] = useState("company"),
    [duration, setDuration] = useState("8"),
    [notice, setNotice] = useState("");
  const dates = weekDates(focus),
    range = calendarDates(focus, month);
  const agenda = useQuery({
    queryKey: ["site-agenda", userId, range[0], range.length],
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase
          .from("site_agenda")
          .select("*", { count: "exact" })
          .gte("work_date", range[0]!)
          .lte("work_date", range[range.length - 1]!)
          .order("work_date")
          .order("id")
          .range(from, to),
      ),
  });
  const events = agenda.error ? [] : (agenda.data ?? []);
  const agendaDays = new Set(events.map((e) => e.work_date));
  const entries = dayEntries(events, focus);
  const query = useQuery({
    queryKey: ["workforce-week", userId, range[0], range.length],
    queryFn: () =>
      readCompleteRows((from, to) =>
        supabase
          .from("workforce_current_days")
          .select("*", { count: "exact" })
          .gte("work_date", range[0]!)
          .lte("work_date", range[range.length - 1]!)
          .order("work_date")
          .order("id")
          .range(from, to),
      ),
  });
  const all = (query.data ?? []).map(currentDaySummary);
  const counts = new Map<string, number>();
  for (const r of all)
    if (!r.cancelled) counts.set(r.work_date, (counts.get(r.work_date) ?? 0) + 1);
  const day = crewDay(all, focus);
  const names = new Map(roster.map((e) => [e.id, e.full_name]));
  const rows = all.filter((r) => dates.includes(r.work_date)),
    conflicts = scheduleConflicts(rows, employees, selectedDates);
  const active = roster.filter((e) => e.is_active);
  const free = active.filter((e) => !day.booked.has(e.id) && !day.canceled.has(e.id));
  const visible = roster.filter((e) => e.is_active || rows.some((r) => r.employee_id === e.id));
  const byCell = new Map(rows.map((r) => [r.employee_id + "|" + r.work_date, r]));
  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  let minutes = 0;
  try {
    minutes = hoursToMinutes(duration);
  } catch {
    /* Show inline validation before confirmation. */
  }
  const summary = query.data ? workforceCost(costRows(rows)) : null;
  const batch = useMutation({
    mutationFn: async () => {
      if (
        !query.data ||
        query.isFetching ||
        !employees.length ||
        !selectedDates.length ||
        employees.some((id) => !active.some((e) => e.id === id)) ||
        selectedDates.some((d) => !dates.includes(d)) ||
        conflicts.length ||
        (project !== "company" && !projects.some((p) => p.id === project))
      )
        throw Error("Review the selected employees, dates and existing assignments.");
      const expected = employees.length * selectedDates.length;
      const r = await supabase.rpc("schedule_workforce_week", {
        _employees: employees,
        _dates: selectedDates,
        _project_id: project === "company" ? null : project,
        _minutes: hoursToMinutes(duration),
      });
      if (r.error) throw r.error;
      if (r.data !== expected)
        throw Error("Schedule result could not be confirmed. Refresh before retrying.");
      return expected;
    },
    onError: () => {
      void query.refetch();
    },
    onSuccess: (n) => {
      setNotice(n + " daily assignments saved.");
      setEmployees([]);
      setSelectedDates([]);
      for (const k of [
        "workforce-week",
        "workforce-days",
        "workforce-project-cost",
        "workforce-pay-period",
      ])
        void qc.invalidateQueries({ queryKey: [k] });
    },
  });
  const busy = batch.isPending;
  function jump(d: string, select = false) {
    setFocus(d);
    setSelectedDates(select ? [d] : []);
    setNotice("");
    batch.reset();
  }
  return (
    <OsCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <OsSectionTitle>Crew calendar</OsSectionTitle>
          <p className="text-xs text-muted-foreground">
            {new Date(focus + "T12:00:00Z").toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}{" "}
            · Pacific work dates
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {["Week", "Month"].map((label) => (
            <OsButton
              key={label}
              variant={month === (label === "Month") ? "primary" : "ghost"}
              disabled={busy}
              aria-pressed={month === (label === "Month")}
              onClick={() => setMonth(label === "Month")}
            >
              {label}
            </OsButton>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-1">
        <OsButton
          variant="ghost"
          disabled={busy}
          onClick={() => jump(month ? changeMonth(focus, -1) : shiftWorkDate(focus, -7))}
        >
          Previous
        </OsButton>
        <OsButton variant="ghost" disabled={busy} onClick={() => jump(anchor)}>
          Selected work date
        </OsButton>
        <OsButton
          variant="ghost"
          disabled={busy}
          onClick={() => jump(month ? changeMonth(focus, 1) : shiftWorkDate(focus, 7))}
        >
          Next
        </OsButton>
      </div>
      {query.error ? (
        <p role="alert">
          Crew calendar unavailable.{" "}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            Retry
          </button>
        </p>
      ) : query.isLoading ? (
        <p>Loading crew schedule…</p>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs sm:gap-1">
            {weekdays.map((label) => (
              <span key={label}>{label}</span>
            ))}
            {range.map((d) => {
              const count = counts.get(d) ?? 0;
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={
                    d + " · " + count + " assigned" + (agendaDays.has(d) ? " · site agenda" : "")
                  }
                  aria-pressed={d === focus}
                  className={
                    "min-h-12 rounded-md border py-1 " +
                    (agendaDays.has(d) ? "border-b-4 border-b-emerald-600 " : "") +
                    (d === focus
                      ? "border-accent bg-accent/10 font-bold"
                      : month && d.slice(0, 7) !== focus.slice(0, 7)
                        ? "text-muted-foreground bg-muted"
                        : "")
                  }
                  disabled={busy}
                  onClick={() => jump(d, true)}
                >
                  {Number(d.slice(-2))}
                  <span className="block text-[10px] text-muted-foreground">{count || "–"}</span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Counts show assigned people. A green line marks site events or deadlines. Pick a date to
            review job sites and select that day for scheduling.
          </p>
          {agenda.error ? (
            <p role="alert">
              Site agenda unavailable.{" "}
              <button className="underline" onClick={() => void agenda.refetch()}>
                Retry
              </button>
            </p>
          ) : agenda.data ? (
            <SiteAgenda
              key={focus}
              date={focus}
              projects={projects}
              userId={userId}
              items={entries}
            />
          ) : (
            <p>Loading site agenda…</p>
          )}
          <CrewSiteMap
            entries={entries}
            userId={userId}
            date={focus}
            projectNames={projectNames}
            names={names}
            sites={day.sites}
            disabled={busy}
            plan={(id) => {
              setProject(id);
              setSelectedDates([focus]);
              setNotice("");
              batch.reset();
              document.getElementById("plan-site-crew")?.scrollIntoView({ block: "start" });
            }}
          />
          <div className="rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {focus} · {day.booked.size} assigned
              </strong>
              <OsButton variant="ghost" disabled={busy} onClick={() => onDay(focus)}>
                Review hours
              </OsButton>
            </div>
            {[...day.sites].map(([id, members]) => (
              <div key={id ?? "company"} className="mt-2 border-t pt-2">
                {id && projectNames.has(id) ? (
                  <Link to="/os/projects/$id" params={{ id }} className="font-medium underline">
                    {projectNames.get(id)}
                  </Link>
                ) : id ? (
                  "Project unavailable"
                ) : (
                  "Company / overhead"
                )}
                {members.map((m) => (
                  <div className="flex flex-wrap justify-between gap-1 py-1 text-xs" key={m.id}>
                    <span>{names.get(m.id) ?? "Unavailable"}</span>
                    <span>
                      {h(m.minutes)}h planned ·{" "}
                      {m.actual === null ? "Pending" : h(m.actual) + "h confirmed"}
                    </span>
                  </div>
                ))}
              </div>
            ))}
            <p className="mt-2 text-xs text-muted-foreground">
              Unassigned · {free.map((p) => p.full_name).join(", ") || "None"}
            </p>
            {day.canceled.size > 0 && (
              <p className="mt-1 text-xs">
                Canceled ·{" "}
                {[...day.canceled].map((id) => names.get(id) ?? "Unavailable").join(", ")}. Reopen
                in the daily editor.
              </p>
            )}
          </div>
          {summary && (
            <div className="grid gap-3 sm:grid-cols-3">
              <OsMetric label="Weekly planned hours" value={h(summary.scheduledMinutes)} />
              <OsMetric label="Confirmed hours" value={h(summary.actualMinutes)} />
              <OsMetric
                label="Estimated loaded planned cost"
                value={money(summary.scheduledCents)}
              />
            </div>
          )}
          <div id="plan-site-crew" className="scroll-mt-24" />
          <SavedCrews
            userId={userId}
            people={active}
            selected={employees}
            choose={setEmployees}
            disabled={busy}
          />
          <fieldset disabled={busy} className="space-y-2">
            <legend className="text-sm font-medium">
              Assign crew · {employees.length} selected
            </legend>
            <div className="flex flex-wrap gap-2">
              {active.map((p) => (
                <label
                  className="flex min-h-10 items-center gap-2 rounded-lg border px-2 text-sm"
                  key={p.id}
                >
                  <input
                    type="checkbox"
                    checked={employees.includes(p.id)}
                    disabled={!employees.includes(p.id) && employees.length >= 100}
                    onChange={() => setEmployees((s) => toggle(s, p.id))}
                  />
                  {p.full_name}
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {dates.map((d, i) => (
                <label
                  className="flex min-h-10 items-center gap-1 rounded border px-2 text-xs"
                  key={d}
                >
                  <input
                    type="checkbox"
                    checked={selectedDates.includes(d)}
                    onChange={() => setSelectedDates((s) => toggle(s, d))}
                  />
                  {weekdays[i]} {d.slice(5)}
                </label>
              ))}
            </div>
          </fieldset>
          <details>
            <summary className="cursor-pointer text-sm">
              Full weekly schedule · {dates[0]} to {dates[6]}
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-xs">
                <thead>
                  <tr>
                    <th className="p-2">
                      <label className="flex gap-2">
                        <input
                          type="checkbox"
                          disabled={busy || !active.length}
                          checked={
                            active.length > 0 &&
                            active.slice(0, 100).every((e) => employees.includes(e.id))
                          }
                          onChange={(e) =>
                            setEmployees(
                              e.target.checked ? active.slice(0, 100).map((x) => x.id) : [],
                            )
                          }
                        />
                        Employee
                      </label>
                    </th>
                    {dates.map((d, i) => (
                      <th key={d} className="p-2">
                        <label className="flex gap-1">
                          <input
                            type="checkbox"
                            disabled={busy}
                            checked={selectedDates.includes(d)}
                            onChange={() => setSelectedDates((s) => toggle(s, d))}
                          />
                          {weekdays[i]} {d.slice(5)}
                        </label>
                        <button
                          type="button"
                          className="mt-1 text-accent underline"
                          onClick={() => onDay(d)}
                          disabled={busy}
                        >
                          Open day
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((e) => (
                    <tr key={e.id} className="border-t">
                      <td className="p-2">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={
                              busy ||
                              !e.is_active ||
                              (!employees.includes(e.id) && employees.length >= 100)
                            }
                            checked={employees.includes(e.id)}
                            onChange={() => setEmployees((s) => toggle(s, e.id))}
                          />
                          {e.full_name}
                          {!e.is_active ? " (inactive)" : ""}
                        </label>
                      </td>
                      {dates.map((d) => {
                        const r = byCell.get(e.id + "|" + d);
                        return (
                          <td key={d} className="p-1">
                            <div
                              className={
                                "min-h-16 rounded border p-2 " +
                                (r
                                  ? r.actual_minutes === null
                                    ? "bg-accent/5"
                                    : "bg-muted"
                                  : employees.includes(e.id) && selectedDates.includes(d)
                                    ? "border-accent bg-accent/10"
                                    : "border-dashed")
                              }
                            >
                              {r ? (
                                <>
                                  <p className="font-medium">
                                    {r.cancelled
                                      ? "Canceled"
                                      : r.allocations
                                          .map((a) =>
                                            a.project_id
                                              ? (projectNames.get(a.project_id) ?? "Project")
                                              : "Company",
                                          )
                                          .join(" / ")}
                                  </p>
                                  <p>{h(r.scheduled_minutes)}h planned</p>
                                  <p className="text-muted-foreground">
                                    {r.cancelled
                                      ? "Reopen via daily editor"
                                      : r.actual_minutes === null
                                        ? "Pending"
                                        : h(r.actual_minutes) + "h confirmed"}
                                  </p>
                                </>
                              ) : employees.includes(e.id) && selectedDates.includes(d) ? (
                                "New assignment"
                              ) : (
                                "—"
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && <p className="p-3 text-sm">Add employees to begin scheduling.</p>}
            </div>
          </details>
          <div className="flex flex-wrap gap-2">
            <OsButton
              variant="ghost"
              disabled={busy}
              onClick={() => setSelectedDates(dates.slice(0, 5))}
            >
              Select weekdays
            </OsButton>
            <OsButton variant="ghost" disabled={busy} onClick={() => setSelectedDates(dates)}>
              Select full week
            </OsButton>
            <OsButton
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setEmployees([]);
                setSelectedDates([]);
              }}
            >
              Clear selection
            </OsButton>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect
              label="Project for selected assignments"
              value={project}
              disabled={busy}
              onChange={(e) => setProject(e.target.value)}
            >
              <option value="company">Company / overhead</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} · {p.name}
                </option>
              ))}
            </OsSelect>
            <OsInput
              label="Hours per selected day"
              value={duration}
              disabled={busy}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>
          {conflicts.length > 0 && (
            <p role="alert" className="text-sm text-destructive">
              Already recorded ·{" "}
              {conflicts
                .map((r) => (names.get(r.employee_id) ?? "Unavailable") + " (" + r.work_date + ")")
                .join(", ")}
              . Review these days first.{" "}
              <button
                type="button"
                className="underline"
                disabled={busy}
                onClick={() =>
                  setEmployees(
                    employees.filter((id) => !conflicts.some((r) => r.employee_id === id)),
                  )
                }
              >
                Remove these people from the whole selection
              </button>
            </p>
          )}
          {duration && !minutes && <p role="alert">Enter between one minute and 24 hours.</p>}
          {minutes > 0 && selectedDates.length > 0 && employees.length > 0 && (
            <p className="text-sm">
              {employees.length} people × {selectedDates.length} days ·{" "}
              {h(minutes * employees.length * selectedDates.length)} planned hours
            </p>
          )}
          <OsButton
            disabled={
              busy ||
              !minutes ||
              query.isFetching ||
              !query.data ||
              !employees.length ||
              !selectedDates.length ||
              conflicts.length > 0 ||
              employees.some((id) => !active.some((e) => e.id === id))
            }
            onClick={() => {
              if (
                window.confirm(
                  "Schedule " +
                    employees.map((id) => names.get(id)).join(", ") +
                    " for " +
                    (projectNames.get(project) ?? "Company / overhead") +
                    " on " +
                    selectedDates.join(", ") +
                    " at " +
                    duration +
                    " hours per day?",
                )
              )
                batch.mutate();
            }}
          >
            Schedule {employees.length * selectedDates.length} assignments
          </OsButton>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {batch.error && (
        <p role="alert" className="text-sm text-destructive">
          {batch.error.message}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Select up to 100 active employees and seven dates. A conflict blocks the whole batch. Use
        Open day to confirm actual hours. This view does not calculate overtime or issue payroll.
      </p>
    </OsCard>
  );
}
