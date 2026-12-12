import { expect, it } from "vitest";
import { calendarDates, changeMonth, crewDay } from "./crew-calendar";
it("uses whole Pacific work weeks through leap days, year changes and DST", () => {
  expect(calendarDates("2024-02-29", true)).toHaveLength(35);
  expect(calendarDates("2026-03-08", true)).toHaveLength(42);
  expect(calendarDates("2026-03-08", false).at(-1)).toBe("2026-03-08");
  expect(changeMonth("2026-12-31", 1)).toBe("2027-01-01");
  expect(changeMonth("2026-01-31", -1)).toBe("2025-12-01");
});
it("counts a split employee once and separates canceled shifts and unconfirmed hours", () => {
  const date = "2026-12-14";
  const work = {
    id: "day",
    employee_id: "a",
    work_date: date,
    hourly_rate_cents: 2000,
    burden_bps: 0,
    revision: 1,
    original_actual_minutes: null,
    allocations: [
      { project_id: null, scheduled_minutes: 120, actual_minutes: null },
      {
        project_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        scheduled_minutes: 360,
        actual_minutes: null,
      },
    ],
  };
  const day = crewDay(
    [
      work,
      { ...work, employee_id: "b", allocations: [] },
      { ...work, employee_id: "c", work_date: "2026-12-15" },
    ],
    date,
  );
  expect([...day.booked]).toEqual(["a"]);
  expect([...day.canceled]).toEqual(["b"]);
  expect(day.sites.size).toBe(2);
  expect(day.sites.get(null)).toEqual([{ id: "a", minutes: 120, actual: null }]);
});
