/** Timekeeping metrics only; not statutory overtime, payroll or paid expenses. */
export type WorkforceCostRow = {
  scheduled_minutes: number;
  actual_minutes: number | null;
  hourly_rate_cents: number;
  burden_bps: number;
};
export function hoursToMinutes(value: string, allowZero = false) {
  if (!/^\d{1,2}(\.\d{1,4})?$/.test(value.trim())) throw Error("Enter valid hours.");
  const minutes = Math.round(Number(value) * 60);
  if (
    !Number.isFinite(minutes) ||
    Number(value) > 24 ||
    minutes < (allowZero ? 0 : 1) ||
    minutes > 1440
  )
    throw Error("Hours must be between " + (allowZero ? "0" : "1 minute") + " and 24.");
  return minutes;
}
export function workforceCost(rows: readonly WorkforceCostRow[]) {
  let scheduledMinutes = 0,
    actualMinutes = 0,
    pendingMinutes = 0,
    confirmed = 0,
    scheduledCents = 0,
    actualCents = 0,
    loadedActualCents = 0;
  for (const r of rows) {
    scheduledMinutes += r.scheduled_minutes;
    scheduledCents += Math.round(
      ((r.scheduled_minutes * r.hourly_rate_cents) / 60) * (1 + r.burden_bps / 10000),
    );
    if (r.actual_minutes === null) {
      pendingMinutes += r.scheduled_minutes;
      continue;
    }
    confirmed++;
    actualMinutes += r.actual_minutes;
    actualCents += Math.round((r.actual_minutes * r.hourly_rate_cents) / 60);
    loadedActualCents += Math.round(
      ((r.actual_minutes * r.hourly_rate_cents) / 60) * (1 + r.burden_bps / 10000),
    );
  }
  return {
    scheduledMinutes,
    actualMinutes,
    pendingMinutes,
    confirmed,
    scheduledCents,
    actualCents,
    loadedActualCents,
  };
}

export function hourlyCostPreview(rate: string, percent: string) {
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(rate) || !/^\d{1,3}(\.\d{1,2})?$/.test(percent)) return null;
  const cents = Math.round(Number(rate) * 100);
  const bps = Math.round(Number(percent) * 100);
  if (cents > 1000000 || bps > 10000) return null;
  const total = workforceCost([
    { scheduled_minutes: 60, actual_minutes: null, hourly_rate_cents: cents, burden_bps: bps },
  ]).scheduledCents;
  return { cents, bps, extra: total - cents, total };
}
