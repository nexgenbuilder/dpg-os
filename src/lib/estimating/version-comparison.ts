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

export type DiffScope = { name: string; quantity: number; unit: string; commercialClass: string };
export type ScopeDiff =
  | { kind: "added"; name: string; after: string }
  | { kind: "removed"; name: string; before: string }
  | { kind: "changed"; name: string; before: string; after: string };

const describe = (s: DiffScope) => `${s.quantity} ${s.unit} · ${s.commercialClass}`;

/** Plain-language scope differences between two versions (older → newer). */
export function summarizeScopeDiff(older: DiffScope[], newer: DiffScope[]): ScopeDiff[] {
  const asCompared = (list: DiffScope[]) =>
    list.map((s, i) => ({ id: String(i), name: s.name, commercialClass: s.commercialClass as CommercialClass, selected: true, dpgCost: 0, src: s }));
  const a = asCompared(older);
  const b = asCompared(newer);
  const out: ScopeDiff[] = [];
  for (const pair of pairVersionScopes(a, b)) {
    const before = pair.a ? older[Number(pair.a.id)] : undefined;
    const after = pair.b ? newer[Number(pair.b.id)] : undefined;
    if (before && !after) out.push({ kind: "removed", name: pair.name, before: describe(before) });
    else if (!before && after) out.push({ kind: "added", name: pair.name, after: describe(after) });
    else if (before && after && describe(before) !== describe(after))
      out.push({ kind: "changed", name: pair.name, before: describe(before), after: describe(after) });
  }
  return out;
}
