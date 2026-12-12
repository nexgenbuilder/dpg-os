import { it, expect, vi } from "vitest";
import { createAgentCredential } from "./credentials.server";
import { rehearsalOperations } from "./rehearsal-operations.server";
import { executeGrantedRead } from "./executor.server";
import type { MetadataSql } from "./persistence.server";
import { parseSiteReview } from "./site-schedule";
const id = "11111111-1111-4111-8111-111111111111";
const dates = ["2026-12-14", "2026-12-15"];
const visit = {
  kind: "delivery",
  partner: "Demo supplier",
  subject: "Pavers",
  day: dates[0],
  starts: 540,
  ends: 600,
};
const plan = { employee_ids: [id], minutes: 480, project_id: id, visit };
const calendar = { projects: [{ id }], visits: [] };
const source = {
  employees: [{ id, name: "Demo", is_active: true, hourly_rate_cents: 2500, burden_bps: 0 }],
  project: { id, name: "Demo" },
  as_of_date: "2026-12-12",
  generated_at: "2026-12-12T12:00:00Z",
  closed_dates: [],
  existing_days: [],
};
const scopes = ["workforce.read", "finance.read", "projects.read"];
function fixture() {
  const key = createAgentCredential(),
    query = vi.fn(async () => [{ calendar, source }]),
    audit = vi.fn(async () => {});
  const registry = rehearsalOperations({ query } as unknown as MetadataSql, key.token);
  const run = (input: unknown, roles = scopes) =>
    executeGrantedRead(
      registry,
      { employeeId: "owner", connectionId: "demo", scopes: roles },
      "preview_site_schedule",
      input,
      audit,
    );
  return { query, run, audit };
}
it("checks all scopes, returns an audited snapshot and passes a combined plan to human review", async () => {
  const { run, query, audit } = fixture();
  for (const s of scopes)
    expect(
      (
        await run(
          { dates, plan: null },
          scopes.filter((x) => x !== s),
        )
      ).status,
    ).toBe("rejected");
  expect(query).not.toHaveBeenCalled();
  expect(await run({ dates, plan: null })).toMatchObject({
    status: "completed",
    result: { calendar, saved: false },
  });
  const result = await run({ dates, plan });
  expect(result).toMatchObject({
    status: "completed",
    result: { status: "preview", approved: false, saved: false, review_plan: { visit } },
  });
  if (result.status !== "completed") throw Error("Expected preview");
  const review = (result.result as { review_plan: object }).review_plan;
  expect(parseSiteReview(review).selection.dates).toEqual(dates);
  expect(() => parseSiteReview({ ...review, visit: { ...visit, day: "2026-12-23" } })).toThrow();
  expect(() => parseSiteReview({ ...review, visit: { ...visit, send: true } })).toThrow();
  expect(query).toHaveBeenCalledTimes(2);
  expect(audit).toHaveBeenCalledWith(
    expect.objectContaining({ phase: "completed", operation: "preview_site_schedule" }),
  );
});
it("withholds the review plan on delivery conflicts or unavailable crew", async () => {
  const { query, run } = fixture();
  query.mockResolvedValueOnce([
    {
      calendar: {
        ...calendar,
        visits: [{ ...visit, partner: "DEMO  Supplier", work_date: dates[0], project_id: id }],
      },
      source,
    },
  ] as never);
  expect(await run({ dates, plan })).toMatchObject({
    result: { status: "blocked", review_plan: null, blockers: [{ code: "visit_conflict" }] },
  });
  query.mockResolvedValueOnce([{ calendar, source: { ...source, employees: [] } }]);
  expect(await run({ dates, plan })).toMatchObject({
    result: { status: "blocked", review_plan: null },
  });
  expect(await run({ dates, plan: { ...plan, visit: { ...visit, ends: 450 } } })).toMatchObject({
    status: "failed",
  });
  expect(query).toHaveBeenCalledTimes(2);
});
