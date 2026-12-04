import { describe, expect, it } from "vitest";
import {
  canMutateEstimateVersionMedia,
  effectiveComparisonVisibility,
  filterCustomerSafeRecordMedia,
  isCustomerSafeVisibility,
  validateBeforeAfterPair,
} from "./record-media";

describe("record-media rules", () => {
  it("allows only client and public photos in customer documents", () => {
    expect(isCustomerSafeVisibility("public")).toBe(true);
    expect(isCustomerSafeVisibility("client")).toBe(true);
    expect(isCustomerSafeVisibility("private")).toBe(false);
    expect(isCustomerSafeVisibility(null)).toBe(false);

    const filtered = filterCustomerSafeRecordMedia([
      { id: "1", visibility: "private", sort_order: 0 },
      { id: "2", visibility: "public", sort_order: 2 },
      { id: "3", visibility: "client", sort_order: 1 },
    ]);
    expect(filtered.map((item) => item.id)).toEqual(["3", "2"]);
  });

  it("keeps photos immutable on locked or sent estimate versions", () => {
    expect(canMutateEstimateVersionMedia("DRAFT")).toBe(true);
    expect(canMutateEstimateVersionMedia("IN_REVIEW")).toBe(true);
    expect(canMutateEstimateVersionMedia("APPROVED")).toBe(false);
    expect(canMutateEstimateVersionMedia("SENT")).toBe(false);
    expect(canMutateEstimateVersionMedia("ACCEPTED")).toBe(false);
    expect(canMutateEstimateVersionMedia("SUPERSEDED")).toBe(false);
    expect(canMutateEstimateVersionMedia("REJECTED")).toBe(false);
  });

  it("requires before/after pairs to be distinct photos from the same project", () => {
    const p1a = { id: "a", project_id: "proj-1", visibility: "public" };
    const p1b = { id: "b", project_id: "proj-1", visibility: "client" };
    const p2 = { id: "c", project_id: "proj-2", visibility: "public" };

    expect(validateBeforeAfterPair(p1a, p1b, "proj-1")).toEqual({ ok: true });
    expect(validateBeforeAfterPair(p1a, p1a, "proj-1").ok).toBe(false);
    expect(validateBeforeAfterPair(p1a, p2, "proj-1").ok).toBe(false);
  });

  it("derives the stricter visibility for a before/after pair", () => {
    expect(effectiveComparisonVisibility("public", "public")).toBe("public");
    expect(effectiveComparisonVisibility("public", "client")).toBe("client");
    expect(effectiveComparisonVisibility("client", "private")).toBe("private");
  });
});