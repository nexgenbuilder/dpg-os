import { afterEach, expect, it, vi } from "vitest";
import { lovableApiKey } from "./gateway.server";

afterEach(() => vi.unstubAllEnvs());

it("requires explicit release even when the runtime already has a provider key", () => {
  vi.stubEnv("LOVABLE_API_KEY", "synthetic-provider-key");
  for (const flag of ["", "no", "true"]) {
    vi.stubEnv("DPG_PAID_AI_ENABLED", flag);
    expect(() => lovableApiKey()).toThrow("Paid AI is disabled");
  }
  vi.stubEnv("DPG_PAID_AI_ENABLED", "yes");
  expect(lovableApiKey()).toBe("synthetic-provider-key");
});
