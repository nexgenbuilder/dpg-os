import { describe, expect, it } from "vitest";
import { findPassages } from "./search";

describe("bid document passages", () => {
  const docs = [
    { id: "a", title: "Site plan", kind: "PLAN", content_text: "Sheet A1\nPatio area 320 SQFT\nGas line at back left corner" },
    { id: "b", title: "Quote", kind: "QUOTE", content_text: "Pavers 4.62 per SQFT" },
  ];
  it("returns the matching passage with its document title for citation", () => {
    const r = findPassages(docs, "gas line");
    expect(r[0]).toMatchObject({ documentId: "a", title: "Site plan", excerpt: "Gas line at back left corner" });
  });
  it("returns nothing when no document mentions the question", () => {
    expect(findPassages(docs, "pergola")).toEqual([]);
  });
});
