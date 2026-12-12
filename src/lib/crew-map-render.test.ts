import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { SitePanel, CrewSiteMap } from "../components/os/crew-site-map";
vi.mock("@/lib/release-client", () => ({ supabase: {} }));
vi.mock("@/lib/os-permissions", () => ({ useCanWrite: () => ({ data: false }) }));
vi.mock("@tanstack/react-router", () => ({ Link: "a" }));
it("keeps the layer opt-in and shows only the selected site crew without granting editors to read-only users", () => {
  const client = new QueryClient();
  client.setQueryData(
    ["crew-map-sites", "demo"],
    [
      {
        id: "p1",
        city: "Alamo",
        status: "ACTIVE",
        revision: 0,
        property_id: "property",
        latitude: null,
        longitude: null,
      },
    ],
  );
  const props = {
    userId: "demo",
    date: "2026-12-14",
    names: new Map([
      ["e", "Test lead"],
      ["b", "Other person"],
    ]),
    sites: new Map([
      ["p1", [{ id: "e", minutes: 450, actual: null }]],
      ["outside", [{ id: "b", minutes: 60, actual: null }]],
    ]),
    projectNames: new Map([["p1", "Test terrace"]]),
    disabled: false,
    plan: () => {},
  };
  const render = (component: typeof CrewSiteMap) =>
    renderToStaticMarkup(
      createElement(QueryClientProvider, { client }, createElement(component, props)),
    );
  expect(render(CrewSiteMap)).not.toContain("Test terrace");
  const html = render(SitePanel);
  for (const s of [
    "Test terrace",
    "Test lead",
    "7h 30m planned",
    "Approximate city center",
    "Plan crew here",
    "1 assigned projects outside",
  ])
    expect(html).toContain(s);
  expect(html).not.toContain("Other person");
  expect(html).not.toContain("Place site pin");
  client.clear();
});
