import { shiftWorkDate, weekDates } from "./workforce-week";
import { currentDaySummary, type CurrentDay } from "./workforce-allocations";

export function changeMonth(day: string, step: number) {
  const first = shiftWorkDate(day, 0).slice(0, 7) + "-01";
  const date = new Date(first + "T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + step);
  return date.toISOString().slice(0, 10);
}
export function calendarDates(day: string, month: boolean) {
  if (!month) return weekDates(day);
  const start = weekDates(changeMonth(day, 0))[0]!;
  const end = weekDates(shiftWorkDate(changeMonth(day, 1), -1))[6]!;
  const dates: string[] = [];
  for (let d = start; d <= end; d = shiftWorkDate(d, 1)) dates.push(d);
  return dates;
}
type SiteMember = { id: string; minutes: number; actual: number | null };
export function crewDay(days: readonly CurrentDay[], date: string) {
  const sites = new Map<string | null, SiteMember[]>(),
    booked = new Set<string>(),
    canceled = new Set<string>();
  for (const day of days) {
    if (day.work_date !== date) continue;
    const row = currentDaySummary(day);
    if (row.cancelled) {
      canceled.add(day.employee_id);
      continue;
    }
    booked.add(day.employee_id);
    for (const a of row.allocations) {
      const members = sites.get(a.project_id) ?? [];
      members.push({ id: day.employee_id, minutes: a.scheduled_minutes, actual: a.actual_minutes });
      sites.set(a.project_id, members);
    }
  }
  return { sites, booked, canceled };
}
