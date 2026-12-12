import { z } from "zod";
import { shiftWorkDate } from "../workforce-week";
import { parseScheduleReview } from "./workforce-schedule-review";
import {
  normalizeScheduleSelection,
  previewWorkforceSchedule,
  type ScheduleSource,
} from "./workforce-schedule-preview";
import type { MetadataSql } from "./persistence.server";

const visit = z
  .object({
    kind: z.enum(["delivery", "subcontractor"]),
    partner: z.string().min(1).max(100),
    subject: z.string().min(1).max(160),
    day: z.string().length(10),
    starts: z.number().int().min(0).max(1438),
    ends: z.number().int().min(1).max(1439),
  })
  .strict();
export const siteInput = z
  .object({
    dates: z.array(z.string().length(10)).min(1).max(7),
    plan: z
      .object({
        employee_ids: z.array(z.string().length(36)).min(1).max(100),
        project_id: z.string().length(36),
        minutes: z.number().int().min(1).max(1440),
        visit: visit.nullable(),
      })
      .strict()
      .nullable(),
  })
  .strict();
type Visit = z.infer<typeof visit>;
type Calendar = {
  projects: { id: string }[];
  visits: (Omit<Visit, "day"> & { project_id: string; work_date: string })[];
};
function validateVisit(v: Visit, dates: string[]) {
  if (
    !dates.includes(v.day) ||
    v.ends <= v.starts ||
    [v.partner, v.subject].some((s) => !s.trim() || s.trim() !== s || /\p{Cc}/u.test(s))
  )
    throw Error("Choose a project workday, valid window and clear company and scope.");
  return v;
}
export function parseSiteReview(value: unknown) {
  if (value && typeof value === "object" && "visit" in value) {
    const { visit: raw, ...rest } = value;
    const schedule = parseScheduleReview(rest);
    if (!schedule.selection.project_id) throw Error("A site appointment requires a project.");
    return { ...schedule, visit: validateVisit(visit.parse(raw), schedule.selection.dates) };
  }
  return { ...parseScheduleReview(value), visit: null };
}
const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
export async function previewSite(
  db: MetadataSql,
  key: { credentialId: string; digest: string },
  input: z.infer<typeof siteInput>,
) {
  const dates = input.dates.map((d) => shiftWorkDate(d, 0)).sort();
  if (new Set(dates).size !== dates.length || dates.at(-1)! > shiftWorkDate(dates[0]!, 6))
    throw Error("Choose distinct dates within one week.");
  const plan = input.plan;
  const selection = plan ? normalizeScheduleSelection({ ...plan, dates }) : null;
  const appointment = plan?.visit ? validateVisit(plan.visit, dates) : null;
  const [row] = await db.query<{ calendar: Calendar | null; source: ScheduleSource | null }>(
    "select dpg_agent_private.read_site_schedule($1::uuid,$2,$3::date[]) calendar, case when $4::uuid[] is not null then dpg_agent_private.read_workforce_schedule_source($1::uuid,$2,$4::uuid[],$3::date[],$5::uuid,$6::integer) end as source",
    [
      key.credentialId,
      key.digest,
      dates,
      selection?.employee_ids ?? null,
      selection?.project_id ?? null,
      selection?.minutes ?? null,
    ],
  );
  if (!row?.calendar) throw Error("Site calendar unavailable.");
  const calendar = row.calendar;
  if (!selection)
    return {
      calendar,
      saved: false,
      approved: false,
      note: "Use available_dates to check each crew member. Existing canceled days require reopening. Never assume attendance or contact a vendor.",
    };
  if (!row.source || !calendar.projects.some((p) => p.id === selection.project_id))
    throw Error("Open demo project required.");
  const preview = previewWorkforceSchedule(selection, row.source);
  const conflict =
    appointment &&
    calendar.visits.some(
      (v) =>
        v.work_date === appointment.day &&
        v.kind === appointment.kind &&
        normalize(v.partner) === normalize(appointment.partner) &&
        v.starts < appointment.ends &&
        appointment.starts < v.ends &&
        (v.kind === "subcontractor" ||
          (v.project_id === selection.project_id &&
            normalize(v.subject) === normalize(appointment.subject))),
    );
  const blockers = conflict
    ? [...preview.blockers, { code: "visit_conflict", date: appointment.day }]
    : preview.blockers;
  return {
    ...preview,
    calendar,
    blockers,
    status: blockers.length ? "blocked" : "preview",
    review_plan:
      blockers.length || !preview.review_plan
        ? null
        : appointment
          ? { ...preview.review_plan, visit: appointment }
          : preview.review_plan,
    note: "Review only. Give the review_plan to an authorized person in Financials → Payroll & workforce → Review an agent schedule. No booking, contact, goods receipt or payment.",
  };
}
