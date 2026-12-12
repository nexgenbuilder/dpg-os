import { expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SiteAgenda } from "../components/os/site-agenda";
import { SitePanel } from "../components/os/crew-site-map";
import { clock, minuteOfDay, dayEntries, type SiteEntry } from "./site-agenda";
vi.mock("@/lib/release-client", () => ({ supabase: {} }));
vi.mock("@tanstack/react-router", () => ({ Link: "a" }));
const access = vi.hoisted(() => ({ data: true }));
vi.mock("@/lib/os-permissions", () => ({ useCanWrite: () => access }));
const date = "2026-12-14";
const delivery: SiteEntry = {
  id: "visit-1",
  project_id: "p",
  visit_id: "1",
  state: "planned",
  kind: "delivery",
  partner: "Demo supplier",
  subject: "Stone",
  starts: 540,
  ends: 600,
  revision: 1,
  work_date: date,
};
const due: SiteEntry = {
  ...delivery,
  id: "target-p",
  kind: "target",
  state: "open",
  starts: null,
  ends: null,
  partner: null,
  visit_id: null,
  subject: "Target completion",
};
it("keeps Pacific dates, orders windows before deadlines and rejects bad clock values", () => {
  expect(dayEntries([due, { ...delivery, work_date: "2026-12-13" }, delivery], date)).toEqual([
    delivery,
    due,
  ]);
  for (const n of [0, 7, 719, 1439]) expect(minuteOfDay(clock(n))).toBe(n);
  for (const time of ["24:00", "01:60", "7:30", ""]) expect(minuteOfDay(time)).toBe(-1);
});
it("shows deliveries without scheduled employees and gates changes without editing deadlines", () => {
  const client = new QueryClient();
  const props = {
    date,
    userId: "demo",
    items: [delivery, due],
    projects: [{ id: "p", project_code: "DEMO-P-001", name: "Synthetic project" }],
  };
  const render = () =>
    renderToStaticMarkup(
      createElement(QueryClientProvider, { client }, createElement(SiteAgenda, props)),
    );
  const html = render();
  expect(html).toContain("09:00–10:00");
  expect(html.match(/Mark confirmed/g)).toHaveLength(1);
  expect(html).toContain("Project deadline");
  access.data = false;
  expect(render()).not.toContain("Reschedule");
  expect(render()).not.toContain("Add visit or delivery");
  client.setQueryData(
    ["crew-map-sites", "demo"],
    [{ id: "p", city: "Alamo", status: "ACTIVE", revision: 0, latitude: null, longitude: null }],
  );
  const map = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(SitePanel, {
        userId: "demo",
        date,
        entries: props.items,
        sites: new Map(),
        names: new Map(),
        projectNames: new Map([["p", "Test"]]),
        disabled: false,
        plan: () => {},
      }),
    ),
  );
  expect(map).toContain("Stone");
  expect(map).toContain("0 assigned");
  client.clear();
});
