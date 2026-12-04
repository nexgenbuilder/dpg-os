import { describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { buildBusinessOperations } from "../agent-core/operations.server";
import { EXECUTIVE_TOOLS } from "../agent-core/executive-pack";

function fixture(allowed: boolean, rows: object[]) {
  const requests: Request[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    requests.push(request);
    if (new URL(request.url).pathname.endsWith("/rpc/can_write")) return Response.json(allowed);
    return Response.json(rows);
  });
  const supabase = createClient<Database>("https://fixture.invalid", "fixture", {
    global: { fetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const ops = buildBusinessOperations({
    supabase,
    userId: "fixture",
    roles: ["estimator"],
    isAdmin: false,
    email: "",
    fullName: "Estimator",
  });
  return {
    requests,
    lookup: (kind: string, search: string) =>
      ops.find_trade_rates.invoke({ kind, search }, { toolCallId: "fixture" }),
  };
}
describe("internal bid rate discovery", () => {
  it("denies internal rate access before querying catalogs", async () => {
    const { lookup, requests } = fixture(false, []);
    expect(await lookup("LABOR", "Installer")).toMatchObject({ available: false });
    expect(requests).toHaveLength(1);
    expect(EXECUTIVE_TOOLS.map((t) => t.name)).not.toContain("find_trade_rates");
  });
  it.each(["LABOR", "SUBCONTRACT"])(
    "queries the current %s catalog and identifies partial results",
    async (kind) => {
      const rows = Array.from({ length: 21 }, (_, id) => ({
        id: String(id),
        rate: 40,
        unit_code: "HR",
      }));
      const { lookup, requests } = fixture(true, rows);
      const result = await lookup(kind, "Patio");
      expect(result).toMatchObject({ kind, truncated: true, rates: rows.slice(0, 20) });
      const query = new URL(requests[1]!.url);
      expect(requests[1]?.method).toBe("GET");
      expect(query.searchParams.get("is_current")).toBe("eq.true");
      expect(query.searchParams.get("effective_date")).toBe(
        "lte." + new Date().toISOString().slice(0, 10),
      );
      if (kind === "LABOR") {
        expect(query.pathname).toBe("/rest/v1/labor_rates");
        expect(query.searchParams.get("labor_classes.is_active")).toBe("eq.true");
        expect(query.searchParams.get("or")).toContain("expiration_date.gte.");
      } else {
        expect(query.pathname).toBe("/rest/v1/subcontractor_rates");
        expect(query.searchParams.get("subcontractors.status")).toBe("eq.ACTIVE");
        expect(query.searchParams.get("trade")).toBe("ilike.%Patio%");
      }
    },
  );
  it("returns an empty catalog without making up a rate", async () => {
    expect(await fixture(true, []).lookup("LABOR", "Unknown")).toMatchObject({
      rates: [],
      truncated: false,
    });
  });
});
