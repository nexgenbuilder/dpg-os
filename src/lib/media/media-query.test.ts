import { describe, expect, it } from "vitest";
import { matchesParsedQuery, parseMediaQuery } from "./media-query";

const now = new Date("2026-10-27T12:00:00Z");
const item = (o: Partial<Parameters<typeof matchesParsedQuery>[0]> = {}) => ({
  filename: "IMG_1.jpg", alt_text: "Travertine pool deck", tags: ["alvarez"], media_kind: "image",
  visibility: "client", category: "before", created_at: "2026-10-20T00:00:00Z", ...o,
});

describe("parseMediaQuery", () => {
  it("turns type, visibility, category and time words into filters", () => {
    const p = parseMediaQuery("client-shareable before photos of the pool last week", now);
    expect(p.kind).toBe("image");
    expect(p.visibility).toBe("client");
    expect(p.category).toBe("before");
    expect(p.since).toBe("2026-10-20");
    expect(p.words).toEqual([["pool", "spa"]]);
  });
  it("matches synonyms and respects filters", () => {
    expect(matchesParsedQuery(item(), parseMediaQuery("spa before", now))).toBe(true);
    expect(matchesParsedQuery(item(), parseMediaQuery("pool videos", now))).toBe(false);
    expect(matchesParsedQuery(item(), parseMediaQuery("internal pool", now))).toBe(false);
  });
  it("excludes files older than the time window", () => {
    expect(matchesParsedQuery(item({ created_at: "2026-09-01T00:00:00Z" }), parseMediaQuery("pool last week", now))).toBe(false);
  });
});
