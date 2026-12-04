import { describe, expect, it } from "vitest";
import { readCompleteRows } from "./complete-rows";

describe("complete reporting reads", () => {
  it("retrieves all 451 records even if server pages are capped below the requested size", async () => {
    const rows = Array.from({ length: 451 }, (_, i) => ({ id: String(i), amount: 2 }));
    const actual = await readCompleteRows(async (from, to) => ({
      data: rows.slice(from, Math.min(to + 1, from + 80)), count: rows.length, error: null,
    }));
    expect(actual).toEqual(rows);
    expect(actual.reduce((sum, row) => sum + row.amount, 0)).toBe(902);
  });
  it("fails on a query error rather than returning partial records", async () => {
    await expect(readCompleteRows(async from => from === 0
      ? { data: [{ id: "a" }], count: 2, error: null }
      : { data: null, count: null, error: { message: "private error" } })).rejects.toThrow();
  });
  it("rejects inconsistent counts and repeated IDs", async () => {
    await expect(readCompleteRows(async from => ({ data: [{ id: String(from) }], count: from ? 3 : 2, error: null }))).rejects.toThrow();
    await expect(readCompleteRows(async () => ({ data: [{ id: "a" }], count: 2, error: null }))).rejects.toThrow();
  });
  it("returns a genuinely empty result and rejects missing counts", async () => {
    await expect(readCompleteRows(async () => ({ data: [], count: 0, error: null }))).resolves.toEqual([]);
    await expect(readCompleteRows(async () => ({ data: [], count: null, error: null }))).rejects.toThrow();
  });
});
