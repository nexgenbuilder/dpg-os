import { describe, expect, it } from "vitest";
import { navGroups } from "./os-nav";
import { TOUR_COPY } from "./agent-core/workspace-tour";
import { hourlyCostPreview, workforceCost } from "./workforce-cost";
import { Route } from "../routes/_authenticated/os.payroll";

describe("Financials payroll", () => {
  it("has one navigation destination and preserves old bookmarks", () => {
    const links = navGroups.flatMap((g) => g.items.map((i) => i.to));
    expect(links.filter((p) => p === "/os/financials")).toHaveLength(1);
    expect(links).not.toContain("/os/payroll");
    expect(TOUR_COPY["/os/financials"]?.tip).toContain("Payroll");
    expect(TOUR_COPY["/os/payroll"]).toBeUndefined();
    const visit = Route.options.beforeLoad as () => void;
    let result: unknown;
    try {
      visit();
    } catch (error) {
      result = error;
    }
    expect(result).toMatchObject({
      options: { to: "/os/financials", search: { view: "workforce" }, replace: true },
    });
  });
  it("keeps the demo allowance out of wages", () => {
    expect(hourlyCostPreview("25", "18")).toEqual({
      cents: 2500,
      bps: 1800,
      extra: 450,
      total: 2950,
    });
    expect(
      workforceCost([
        { scheduled_minutes: 480, actual_minutes: 480, hourly_rate_cents: 2500, burden_bps: 1800 },
      ]),
    ).toMatchObject({ actualCents: 20000, loadedActualCents: 23600 });
  });
  it("supports zero and fractional employer costs", () => {
    expect(hourlyCostPreview("20", "0")?.total).toBe(2000);
    expect(hourlyCostPreview("20", "7.25")?.total).toBe(2145);
    for (const value of ["", "-1", "100.01", "7.345", "NaN"])
      expect(hourlyCostPreview("20", value)).toBeNull();
  });
});
