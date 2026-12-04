import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPlatformSettings } from "./platform-runtime.server";
import { externalReadsVerified } from "./pilot-gates.server";
import { createAgentDispatcher, dispatchAgentRoute } from "./pilot-router.server";
import { EXECUTIVE_SCOPES, EXECUTIVE_TOOLS } from "./executive-pack";
import { buildBusinessOperations } from "./operations.server";
import { discoverGrantedReads } from "./executor.server";
import type { BusinessOperationContext } from "./context.server";

const ref = "x".repeat(20);
beforeEach(() => {
  const settings = {
    DPG_AGENT_PROJECT_REF: ref,
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
    SUPABASE_URL: `https://${ref}.supabase.co`,
    DPG_AGENT_OWNER_ID: "11111111-1111-4111-8111-111111111111",
    DPG_AGENT_ORIGIN: "https://example.invalid",
    DPG_AGENT_ENCRYPTION_KEY: "ab".repeat(32),
    DPG_AGENT_METADATA_DATABASE_URL: `postgresql://dpg_agent_runtime:fixture@db.${ref}.supabase.co/postgres`,
    DPG_AGENT_REVIEWED_TOOLS: "sales_pipeline",
    DPG_AGENT_EXTERNAL_READS: "",
    DPG_AGENT_PILOT_MODE: "",
    DPG_AGENT_OWNER_CATALOG: "",
    DPG_AGENT_EMPLOYEE_ENROLLMENT: "",
  };
  for (const [key, value] of Object.entries(settings)) vi.stubEnv(key, value);
});
afterEach(() => vi.unstubAllEnvs());
describe("Lovable pilot configuration", () => {
  it("pins the runtime to the designated project, login and owner", () => {
    expect(readPlatformSettings().reviewed).toEqual(["sales_pipeline"]);
    expect(externalReadsVerified()).toBe(false);
  });
  it.each([
    ["SUPABASE_URL", "https://other.supabase.co"],
    ["DPG_AGENT_OWNER_ID", "owner"],
    ["DPG_AGENT_ORIGIN", "http://example.invalid"],
    ["DPG_AGENT_ENCRYPTION_KEY", ""],
    ["SUPABASE_PUBLISHABLE_KEY", "sb_secret_fixture"],
    ["DPG_AGENT_REVIEWED_TOOLS", "create_task"],
    ["DPG_AGENT_REVIEWED_TOOLS", "find_media"],
    [
      "DPG_AGENT_METADATA_DATABASE_URL",
      `postgres://postgres:fixture@db.${ref}.supabase.co/postgres`,
    ],
    [
      "DPG_AGENT_METADATA_DATABASE_URL",
      "postgres://dpg_agent_runtime:fixture@db.other.supabase.co/postgres",
    ],
  ])("rejects an invalid %s", (key, value) => {
    vi.stubEnv(key, value);
    expect(readPlatformSettings).toThrow();
  });
  it("requires an explicit employee gate and rejects write names in expanded mode",()=>{
    vi.stubEnv("DPG_AGENT_PILOT_MODE","employee-pilot");
    vi.stubEnv("DPG_AGENT_REVIEWED_TOOLS","my_work_summary");
    expect(readPlatformSettings).toThrow();
    vi.stubEnv("DPG_AGENT_EMPLOYEE_ENROLLMENT","authorization-verified");
    expect(readPlatformSettings().teamMode).toBe(true);
    vi.stubEnv("DPG_AGENT_REVIEWED_TOOLS","create_task");
    expect(readPlatformSettings).toThrow();
  });
  it("provides scoped discovery while both business transports are locked", async () => {
    const handler = vi.fn(async () => new Response("ok"));
    const dispatch = createAgentDispatcher(
      async () => ({ center: handler, mcp: handler, operator: handler }),
      externalReadsVerified,
    );
    const call = (path: string) => dispatch(new Request("https://example.invalid" + path));
    expect((await call("/api/agent/admin")).status).toBe(200);
    expect((await call("/api/agent/v1/tools")).status).toBe(200);
    for (const path of ["/api/agent/v1/execute", "/api/mcp"]) {
      const r = await call(path);
      expect(r.status).toBe(503);
      expect(await r.json()).toMatchObject({ error: { code: "EXTERNAL_READS_DISABLED" } });
    }
    expect(handler).toHaveBeenCalledTimes(2);
    vi.stubEnv("DPG_AGENT_EXTERNAL_READS", "authorization-verified");
    expect((await call("/api/mcp")).status).toBe(200);
  });
  it("releases request resources on handler failures and gated routes", async () => {
    const close = vi.fn(async () => {});
    const handler = vi.fn(async () => {
      throw new Error("fixture failure");
    });
    const dispatch = createAgentDispatcher(
      async () => ({ close, center: handler, mcp: handler, operator: handler }),
      () => false,
    );
    for (const path of ["/api/mcp", "/api/agent/admin"]) {
      expect((await dispatch(new Request("https://example.invalid" + path))).status).toBe(503);
    }
    expect(handler).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(2);
  });
  it.each(["", "staging", "production"])(
    "leaves the public dispatcher disabled in mode %s",
    async (mode) => {
      vi.stubEnv("DPG_AGENT_PILOT_MODE", mode);
      expect(
        await (
          await dispatchAgentRoute(new Request("https://example.invalid/api/agent/admin"))
        ).json(),
      ).toMatchObject({ error: { code: "PILOT_DISABLED" } });
    },
  );
  it("discovers every executive pack tool through the read registry", () => {
    const registry = buildBusinessOperations({} as BusinessOperationContext);
    const names = discoverGrantedReads(registry, EXECUTIVE_SCOPES).map((t) => t.name);
    for (const tool of EXECUTIVE_TOOLS) expect(names).toContain(tool.name);
    expect(EXECUTIVE_SCOPES.every((scope) => scope.endsWith(".read"))).toBe(true);
  });
});
