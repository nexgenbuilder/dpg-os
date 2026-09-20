import { describe, expect, it } from "vitest";
import { pairVersionScopes, type ComparedScope } from "./version-comparison";
const scope = (
  id: string,
  name: string,
  dpgCost: number,
  commercialClass: ComparedScope["commercialClass"] = "BASE",
): ComparedScope => ({ id, name, dpgCost, commercialClass, selected: commercialClass === "BASE" });
describe("version scope comparisons", () => {
  it("retains repeated names instead of collapsing distinct scopes", () => {
    const pairs = pairVersionScopes(
      [scope("1", "Patio", 100), scope("2", "Patio", 200)],
      [scope("new1", "Patio", 110), scope("new2", "Patio", 230), scope("new3", "Patio", 300)],
    );
    expect(pairs.map((pair) => [pair.a?.dpgCost, pair.b?.dpgCost])).toEqual([
      [100, 110],
      [200, 230],
      [undefined, 300],
    ]);
    expect(new Set(pairs.map((pair) => pair.key)).size).toBe(3);
  });
  it("preserves class changes and treats renamed scopes as separate entries", () => {
    const pairs = pairVersionScopes(
      [scope("1", "Kitchen", 100), scope("2", "Wall", 50)],
      [scope("new1", "Kitchen", 100, "EXCLUDED"), scope("new2", "Garden wall", 60)],
    );
    expect(pairs[0]!.a?.commercialClass).toBe("BASE");
    expect(pairs[0]!.b?.commercialClass).toBe("EXCLUDED");
    expect(pairs[0]!.b?.selected).toBe(false);
    expect(pairs[1]!.b).toBeUndefined();
    expect(pairs[2]!.a).toBeUndefined();
  });
});
