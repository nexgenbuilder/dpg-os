import { describe, expect, it } from "vitest";

import { bucketFor, isCustomerSafe, matchesMediaSearch, normalizeTags, visibilityChangeBlocker } from "./media-rules";

const none = { websiteUses: 0, lockedProposalUses: 0 };

describe("media visibility rules", () => {
  it("allows widening visibility even when used", () => {
    expect(visibilityChangeBlocker("private", "public", { websiteUses: 3, lockedProposalUses: 2 })).toBeNull();
  });
  it("blocks leaving Website while the site uses the asset", () => {
    expect(visibilityChangeBlocker("public", "client", { websiteUses: 1, lockedProposalUses: 0 })).toMatch(/website/);
  });
  it("blocks making a sent-proposal asset Internal", () => {
    expect(visibilityChangeBlocker("client", "private", { websiteUses: 0, lockedProposalUses: 1 })).toMatch(/proposal/);
  });
  it("allows narrowing an unused asset", () => {
    expect(visibilityChangeBlocker("public", "private", none)).toBeNull();
  });
  it("only client-shareable or website, non-archived assets are customer safe", () => {
    expect(isCustomerSafe("private", false)).toBe(false);
    expect(isCustomerSafe("client", false)).toBe(true);
    expect(isCustomerSafe("public", true)).toBe(false);
  });
  it("stores non-website uploads privately", () => {
    expect(bucketFor("public")).toBe("site-media");
    expect(bucketFor("client")).toBe("project-media");
  });
  it("normalizes and de-duplicates tags", () => {
    expect(normalizeTags([" Pavers", "pavers", "Travertine  Deck", ""])).toEqual(["pavers", "travertine deck"]);
  });
  it("searches tags and description", () => {
    const item = { filename: "IMG_1.jpg", alt_text: null, description: "Finished pool", tags: ["travertine"] };
    expect(matchesMediaSearch(item, "pool travertine")).toBe(true);
    expect(matchesMediaSearch(item, "pergola")).toBe(false);
  });
});
