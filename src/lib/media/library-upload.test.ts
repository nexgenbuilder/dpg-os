import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { sha256Hex, withRetry } from "./library-upload";

describe("media upload reliability", () => {
  it("retries a failing step up to 3 times, then succeeds", async () => {
    let n = 0;
    const r = await withRetry(async () => { if (++n < 3) throw new Error("net"); return "ok"; }, 3, 1);
    expect(r).toBe("ok");
    expect(n).toBe(3);
  });
  it("gives up after 3 attempts", async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw new Error("net"); }, 3, 1)).rejects.toThrow("net");
    expect(n).toBe(3);
  });
  it("identical files get identical fingerprints", async () => {
    const a = await sha256Hex(new Blob(["patio"]));
    expect(a).toBe(await sha256Hex(new Blob(["patio"])));
    expect(a).not.toBe(await sha256Hex(new Blob(["pool"])));
  });
});
