/** Pure helpers for Ask DPG handoffs: who is a good owner for a piece of work. */

export type OwnerCandidate = { id: string; name: string; roles: string[]; open: number; overdue: number };

/** Which roles naturally own each kind of work. */
export const ROLE_FIT: Record<string, string[]> = {
  lead: ["business_development", "sales_rep"],
  opportunity: ["sales_rep", "business_development"],
  estimate: ["sales_rep", "owner_admin"],
  proposal: ["sales_rep", "owner_admin"],
  project: ["project_manager"],
  field: ["field", "project_manager"],
  invoice: ["accounting"],
  billing: ["accounting"],
};

/**
 * Rank teammates: people whose role fits come first, then lighter workload
 * (overdue counts double). Never includes the person asking.
 */
export function suggestOwners(kind: string, people: OwnerCandidate[], me: string, limit = 3): (OwnerCandidate & { fits: boolean; load: number })[] {
  const fit = ROLE_FIT[kind.toLowerCase()] ?? [];
  return people
    .filter((p) => p.id !== me)
    .map((p) => ({ ...p, fits: p.roles.some((r) => fit.includes(r)), load: p.open + p.overdue * 2 }))
    .sort((a, b) => Number(b.fits) - Number(a.fits) || a.load - b.load || a.name.localeCompare(b.name))
    .slice(0, limit);
}
