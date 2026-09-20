import { describe, expect, it } from "vitest";
import type { Tables } from "@/integrations/supabase/types";
import { applyCurrentLaborRates } from "./catalog";

const crew = {
  id: "crew",
  name: "Paver crew",
  default_rate: 280,
  default_unit_code: "DAY",
  cost_method: "DAILY",
  default_burden_factor: 0.18,
} as Tables<"labor_classes">;
const rate = (patch: Partial<Tables<"labor_rates">> = {}) =>
  ({
    id: "rate",
    labor_class_id: "crew",
    rate: 360,
    unit_code: "DAY",
    cost_method: "DAILY",
    burden_factor: 0.2,
    effective_date: "2026-09-01",
    expiration_date: null,
    is_current: true,
    created_at: "2026-09-01T00:00:00Z",
    ...patch,
  }) as Tables<"labor_rates">;

describe("catalog labor pricing for new selections", () => {
  it("uses the latest current rate with its unit and burden without mutating defaults", () => {
    const current = applyCurrentLaborRates(
      [crew],
      [
        rate({ rate: 300, effective_date: "2026-08-01" }),
        rate({ rate: 125, unit_code: "HOUR", cost_method: "HOURLY", burden_factor: 0.15 }),
      ],
      "2026-09-20",
    )[0]!;
    expect([
      current.default_rate,
      current.default_unit_code,
      current.cost_method,
      current.default_burden_factor,
    ]).toEqual([125, "HOUR", "HOURLY", 0.15]);
    expect(crew.default_rate).toBe(280);
  });
  it("ignores retired, expired, future and unrelated rates", () => {
    const invalid = [
      rate({ is_current: false }),
      rate({ expiration_date: "2026-09-19" }),
      rate({ effective_date: "2026-10-01" }),
      rate({ labor_class_id: "other" }),
    ];
    expect(applyCurrentLaborRates([crew], invalid, "2026-09-20")[0]).toEqual(crew);
  });
});
