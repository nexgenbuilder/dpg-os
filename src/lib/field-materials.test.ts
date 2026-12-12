import { it, expect } from "vitest";
import { parseLines, checkBatch } from "./field-materials";
const item = { name: " Stone ", unit: "sq ft", quantity: 12.5 };
it("accepts the same fields from an agent or an employee", () => {
  expect(parseLines(JSON.stringify([item]))).toEqual([{ ...item, name: "Stone" }]);
});
it("rejects an entire invalid batch including attempts to set trusted fields", () => {
  for (const patch of [
    { name: " " },
    { unit: "" },
    { quantity: 0 },
    { quantity: -1 },
    { quantity: "10" },
    { quantity: null },
    { verified_in_walkthrough: true },
    { material_list_id: "other" },
    { price: 1 },
  ]) {
    expect(() => parseLines(JSON.stringify([item, { ...item, ...patch }]))).toThrow(/Line 2/);
  }
  for (const raw of ["[]", "null", "bad", JSON.stringify(Array(51).fill(item))])
    expect(() => parseLines(raw)).toThrow();
});
it("catches repeat pastes and preserves distinct areas and selections", () => {
  expect(() => checkBatch([item], [{ ...item, name: "stone", quantity: 88 }])).toThrow();
  expect(() => checkBatch([item, item], [])).toThrow();
  checkBatch(
    [
      { ...item, notes: "Patio" },
      { ...item, spec: "Ivory" },
    ],
    [item],
  );
});
