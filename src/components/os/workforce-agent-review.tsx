import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/lib/release-client";
import { parseSiteReview } from "@/lib/agent-core/site-schedule";
import { clock } from "@/lib/site-agenda";
import { useCanWrite } from "@/lib/os-permissions";
type ScheduleReview = ReturnType<typeof parseSiteReview>;
import { reviewScheduleCost } from "@/lib/agent-core/workforce-schedule-review";
import type { Tables } from "@/lib/release-schema";
import { OsCard, OsSectionTitle } from "./os-ui";
import { OsButton } from "./os-form";
type Props = {
  roster: Tables<"workforce_employees">[];
  projects: { id: string; name: string; project_code: string }[];
  onSaved: () => void;
};
const money = (c: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(c / 100);
export function WorkforceAgentReview({ roster, projects, onSaved }: Props) {
  const [raw, setRaw] = useState(""),
    [review, setReview] = useState<ScheduleReview | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const project = review?.selection.project_id
    ? projects.find((p) => p.id === review.selection.project_id)
    : null;
  const canPlan = useCanWrite("projects").data === true;
  const stale = review
    ? review.rates.some(
        (r) =>
          !roster.some(
            (w) =>
              w.id === r.employee_id &&
              w.is_active &&
              w.hourly_rate_cents === r.hourly_rate_cents &&
              w.burden_bps === r.burden_bps,
          ),
      ) ||
      (!!review.selection.project_id && (!project || project.name !== review.project_name))
    : false;
  const cost = review
    ? reviewScheduleCost({
        selection: review.selection,
        rates: review.rates,
        project_name: review.project_name,
      })
    : null;
  const save = useMutation({
    retry: false,
    mutationFn: async (plan: ScheduleReview) => {
      if (stale) throw Error("Roster or project changed. Generate a new preview.");
      const { selection, rates, project_name, visit } = plan;
      if (visit && (!canPlan || !selection.project_id || !project_name))
        throw Error("Project access required for site visits.");
      const args = {
        _employees: selection.employee_ids,
        _dates: selection.dates,
        _project_id: selection.project_id,
        _minutes: selection.minutes,
        _rates: rates,
        _project_name: project_name,
      };
      const r = visit
        ? await supabase.rpc("save_reviewed_site_schedule", {
            ...args,
            _project_id: selection.project_id!,
            _project_name: project_name!,
            _visit: crypto.randomUUID(),
            _day: visit.day,
            _partner: visit.partner,
            _subject: visit.subject,
            _kind: visit.kind,
            _starts: visit.starts,
            _ends: visit.ends,
          })
        : await supabase.rpc("save_reviewed_workforce_schedule", args);
      if (r.error) throw Error(r.error.message || "Schedule could not be saved.");
      if (r.data !== selection.employee_ids.length * selection.dates.length)
        throw Error(
          "Save result could not be confirmed. Refresh and inspect workdays before retrying.",
        );
      return r.data;
    },
    onSuccess: (n, plan) => {
      setNotice(
        n +
          " assignments saved." +
          (plan.visit ? " Site appointment planned. No notification sent." : ""),
      );
      setReview(null);
      setRaw("");
      onSaved();
    },
    onError: (e) => {
      setError(e.message + " Refresh the schedule before retrying.");
      setReview(null);
      onSaved();
    },
  });
  return (
    <OsCard className="space-y-3">
      <OsSectionTitle>Review an agent schedule</OsSectionTitle>
      <p className="text-sm text-muted-foreground">
        Paste only the review_plan object from an authorized agent's schedule preview. Review the
        exact employees, dates, project and estimated loaded cost. Nothing is saved until you
        confirm. This is a scheduling tool, not payroll disbursement.
      </p>
      <textarea
        aria-label="Agent schedule review plan"
        className="w-full rounded border bg-background p-3 text-xs"
        rows={4}
        value={raw}
        maxLength={100000}
        disabled={save.isPending}
        onChange={(e) => {
          setRaw(e.target.value);
          setReview(null);
          setError("");
          setNotice("");
        }}
      />
      <OsButton
        variant="ghost"
        disabled={save.isPending || !raw.trim()}
        onClick={() => {
          try {
            setReview(parseSiteReview(JSON.parse(raw)));
            setError("");
            setNotice("");
          } catch (e) {
            setReview(null);
            setError(e instanceof Error ? e.message : "Invalid plan.");
          }
        }}
      >
        Review plan
      </OsButton>
      {review && cost && (
        <div className="space-y-2 rounded border p-3">
          <p className="font-medium">
            {project
              ? project.project_code + " · " + project.name
              : review.selection.project_id
                ? "Project unavailable"
                : "Company / overhead"}
          </p>
          <p className="text-sm">
            {review.selection.dates.join(", ")} · {(review.selection.minutes / 60).toFixed(2)} hours
            per day
          </p>
          <p className="text-sm">
            {cost.assignment_count} assignments · {(cost.scheduled_minutes / 60).toFixed(2)} total
            hours · {money(cost.planned_loaded_cost_cents)} estimated loaded cost
          </p>
          {review.visit && (
            <div className="rounded border p-3 text-sm break-words">
              <strong>
                {review.visit.kind === "delivery" ? "Material delivery" : "Subcontractor visit"} ·{" "}
                {review.visit.partner}
              </strong>
              <p>
                {review.visit.day} · {clock(review.visit.starts)}–{clock(review.visit.ends)} Pacific
              </p>
              <p>{review.visit.subject}</p>
              <p>Internal plan only. No messages or receipts will be created.</p>
              {!canPlan && <p role="alert">Project permission required for a combined plan.</p>}
            </div>
          )}
          <div className="max-h-56 overflow-y-auto text-sm">
            {review.rates.map((r) => (
              <div className="flex justify-between gap-2 border-b py-1" key={r.employee_id}>
                <span>
                  {roster.find((w) => w.id === r.employee_id)?.full_name ?? r.employee_id}
                </span>
                <span>
                  {money(r.hourly_rate_cents)}/hr + {r.burden_bps / 100}%
                </span>
              </div>
            ))}
          </div>
          {stale && (
            <p role="alert" className="text-sm text-destructive">
              Current roster or project differs from this plan. Generate a new preview.
            </p>
          )}
          <OsButton
            disabled={save.isPending || stale || (!!review.visit && !canPlan)}
            onClick={() => {
              if (
                window.confirm(
                  "Save all " +
                    cost.assignment_count +
                    " reviewed assignments" +
                    (review.visit ? " and the site appointment" : "") +
                    "?",
                )
              ) {
                setError("");
                save.mutate(review);
              }
            }}
          >
            {save.isPending ? "Saving…" : "Confirm and save schedule"}
          </OsButton>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
    </OsCard>
  );
}
