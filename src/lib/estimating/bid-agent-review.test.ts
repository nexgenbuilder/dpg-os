import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { buildBusinessOperations } from "../agent-core/operations.server";

vi.mock("../proposals/documents.server", () => ({
  loadProposal: async () => ({ proposal: { baseContractPrice: 1200 } }),
}));
it("reviews the selected bid version, including pricing blockers on later pages", async () => {
  const id = crypto.randomUUID();
  const questions = Array.from({ length: 201 }, (_, i) => ({
    id: String(i),
    status: "OPEN",
    question: "Fixture " + i,
    blocks_pricing: i === 200,
  }));
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init),
      url = new URL(req.url);
    if (url.pathname.endsWith("/rpc/can_write")) return Response.json(false);
    expect(req.method).toBe("GET");
    if (url.pathname.endsWith("/estimate_versions")) {
      expect(url.searchParams.get("id")).toBe("eq." + id);
      return Response.json({
        id,
        estimate_id: "fixture",
        status: "IN_REVIEW",
        version_number: 3,
        selling_price: 1900,
      });
    }
    const lines = url.pathname.endsWith("/estimate_cost_lines");
    expect(url.searchParams.get(lines ? "estimate_scopes.version_id" : "version_id")).toBe(
      "eq." + id,
    );
    const rows = lines
      ? [{ id: "line", scope_id: "scope", unit_cost: 0, line_type: "LABOR" }]
      : url.pathname.endsWith("/estimate_scopes")
        ? [{ id: "scope", quantity: 1 }]
        : questions;
    const offset = Number(url.searchParams.get("offset"));
    const page = rows.slice(offset, offset + 200);
    return Response.json(page, {
      headers: { "content-range": offset + "-" + (offset + page.length - 1) + "/" + rows.length },
    });
  };
  const supabase = createClient<Database>("https://fixture.invalid", "fixture", {
    global: { fetch },
    auth: { persistSession: false },
  });
  const ops = buildBusinessOperations({
    supabase,
    userId: "test",
    roles: [],
    isAdmin: false,
    fullName: "",
    email: "",
  });
  const result = await ops.review_estimate.invoke({ version_id: id }, { toolCallId: "check" });
  expect(result).toMatchObject({
    version: 3,
    proposalPath: "/os/proposal/" + id,
    bidStudio: { stage: "Review" },
    pricingQuestions: 1,
    basePrice: 1200,
    scopes: [{ hasLines: true, unpricedLines: 1 }],
  });
  expect(result).not.toHaveProperty("sellingPrice");
});
