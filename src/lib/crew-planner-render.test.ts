import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { WorkforceWeek } from "../components/os/workforce-week";

vi.mock("@/lib/release-client", () => ({ supabase: {} }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: "a",
}));
it("renders a synthetic crew, the available roster and pending hours without counting canceled work", () => {
  const client = new QueryClient();
  const anchor = "2026-12-14";
  const roster = ["Lead", "Helper", "Available"].map((full_name, i) => ({
    id: String(i),
    full_name,
    is_active: true,
    hourly_rate_cents: 2500,
    burden_bps: 0,
    created_at: anchor,
    created_by: "demo",
  }));
  const work = {
    employee_id: "0",
    id: "test",
    work_date: anchor,
    allocations: [{ scheduled_minutes: 480, actual_minutes: null, project_id: null }],
    hourly_rate_cents: 2500,
    burden_bps: 0,
  };
  client.setQueryData(
    ["workforce-week", "demo", anchor, 7],
    [work, { ...work, id: "other", employee_id: "1", allocations: [] }],
  );
  client.setQueryData(
    ["shared-crews", "demo"],
    [{ id: "crew", name: "Patio team", members: ["0", "1"], foreman: "0" }],
  );
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(WorkforceWeek, {
        userId: "demo",
        anchor,
        roster,
        projects: [],
        onDay: () => {},
      }),
    ),
  );
  expect(html).toContain("Patio team");
  expect(html).toContain("Foreman · Lead");
  expect(html).toContain("Unassigned · Available");
  expect(html).toContain("Canceled · Helper");
  expect(html).toContain("8.00h planned · Pending");
  expect(html).toContain("2026-12-14 · 1 assigned");
  expect(html.match(/aria-label="2026-12-\d+ · \d+ assigned"/g)).toHaveLength(7);
  client.clear();
});
