import { describe, expect, it } from "vitest";
import { canClientDecide, generateShareToken, isShareLinkExpired, nextStatusOnView } from "./share-rules";

describe("client share link rules", () => {
  it("transitions sent -> viewed on open, without overwriting approved", () => {
    expect(nextStatusOnView("sent")).toBe("viewed");
    expect(nextStatusOnView("viewed")).toBe("viewed");
    expect(nextStatusOnView("approved")).toBe("approved");
    expect(nextStatusOnView("changes_requested")).toBe("changes_requested");
  });

  it("blocks decisions on expired or already-decided links", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(isShareLinkExpired(past)).toBe(true);
    expect(canClientDecide("sent", future)).toBe(true);
    expect(canClientDecide("viewed", future)).toBe(true);
    expect(canClientDecide("approved", future)).toBe(false);
    expect(canClientDecide("viewed", past)).toBe(false);
  });

  it("generates a 48-character random hex token", () => {
    const t1 = generateShareToken();
    const t2 = generateShareToken();
    expect(t1).toMatch(/^[0-9a-f]{48}$/);
    expect(t1).not.toBe(t2);
  });
});