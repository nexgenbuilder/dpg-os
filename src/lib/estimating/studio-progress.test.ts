import { describe, expect, it } from "vitest";
import { studioProgress } from "./studio-progress";

const draft = { status: "DRAFT", scopeCount: 0, lineCount: 0, sellingPrice: 0 };
describe("read-only Bid Studio progress", () => {
  it("starts an empty draft in Discovery", () => {
    expect(studioProgress(draft).stage).toBe("Discovery");
  });
  it("shows Scope when scopes have no recorded cost lines", () => {
    expect(studioProgress({ ...draft, scopeCount: 2 }).stage).toBe("Scope");
  });
  it("does not treat a saved price as approval or internal review", () => {
    expect(studioProgress({ ...draft, scopeCount: 2, lineCount: 3, sellingPrice: 246735.90 }).stage).toBe("Pricing");
  });
  it("shows Review only from the recorded internal review status", () => {
    expect(studioProgress({ ...draft, status: "IN_REVIEW" }).stage).toBe("Review");
  });
  it.each(["APPROVED", "SENT", "ACCEPTED"])("shows Proposal for %s", (status) => {
    expect(studioProgress({ ...draft, status }).stage).toBe("Proposal");
  });
  it.each(["REJECTED", "SUPERSEDED"])("never presents %s as a completed proposal", (status) => {
    expect(studioProgress({ ...draft, status }).stage).toBe("Review");
  });
});