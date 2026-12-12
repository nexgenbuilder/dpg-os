import type { Database } from "./release-schema";
export type SiteEntry = Database["public"]["Views"]["site_agenda"]["Row"];
export function clock(minutes: number) {
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0")
  );
}
export function minuteOfDay(time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return -1;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}
export function entryLabel(e: SiteEntry) {
  if (e.starts === null || e.ends === null)
    return e.kind === "milestone" ? "Milestone due" : "Project deadline";
  return (
    (e.kind === "delivery" ? "Delivery" : "Subcontractor") +
    " · " +
    clock(e.starts) +
    "–" +
    clock(e.ends) +
    " · " +
    e.state
  );
}
export function dayEntries(rows: SiteEntry[], day: string) {
  return rows
    .filter((row) => row.work_date === day)
    .sort((a, b) => (a.starts ?? 1440) - (b.starts ?? 1440) || a.id.localeCompare(b.id));
}
