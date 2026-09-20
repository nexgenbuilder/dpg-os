import type { CommercialClass } from "./types";

export type ComparedScope = {
  id: string;
  name: string;
  commercialClass: CommercialClass;
  selected: boolean;
  dpgCost: number;
};

/** Revisions have new IDs. Match equal names by occurrence, preserving duplicates. */
export function pairVersionScopes(a: ComparedScope[], b: ComparedScope[]) {
  const counts = new Map<string, number>();
  const index = (scopes: ComparedScope[]) => {
    counts.clear();
    return scopes.map((scope) => {
      const occurrence = (counts.get(scope.name) ?? 0) + 1;
      counts.set(scope.name, occurrence);
      return { key: JSON.stringify([scope.name, occurrence]), scope, occurrence };
    });
  };
  const left = index(a);
  const right = index(b);
  const rightMap = new Map(right.map((item) => [item.key, item]));
  const leftKeys = new Set(left.map((item) => item.key));
  return [
    ...left.map((item) => ({
      key: item.key,
      name: item.scope.name,
      occurrence: item.occurrence,
      a: item.scope,
      b: rightMap.get(item.key)?.scope,
    })),
    ...right
      .filter((item) => !leftKeys.has(item.key))
      .map((item) => ({
        key: item.key,
        name: item.scope.name,
        occurrence: item.occurrence,
        a: undefined,
        b: item.scope,
      })),
  ];
}
