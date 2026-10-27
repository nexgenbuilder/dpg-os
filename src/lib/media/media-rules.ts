/** Shared, pure rules for Media Studio. */

export const VISIBILITIES = [
  { id: "private", label: "Internal", hint: "Team only" },
  { id: "client", label: "Client-shareable", hint: "Allowed in proposals and client documents" },
  { id: "public", label: "Website", hint: "Public — usable on the website" },
] as const;
export type Visibility = (typeof VISIBILITIES)[number]["id"];

export const visibilityLabel = (v: string) =>
  VISIBILITIES.find((x) => x.id === v)?.label ?? v;

export const MEDIA_AI_CATEGORIES = [
  "before",
  "progress",
  "completed",
  "issue",
  "material",
  "inspiration",
  "marketing",
] as const;

export const UPLOAD_CATEGORIES = [
  ["before", "Before"],
  ["progress", "Construction progress"],
  ["completed", "Completed project"],
  ["issue", "Issue"],
  ["material", "Material"],
  ["inspiration", "Inspiration"],
  ["marketing", "Marketing"],
  ["website", "Website / blog"],
  ["rendering", "Approved rendering"],
  ["proposal", "Proposal media"],
] as const;

const RANK: Record<string, number> = { private: 0, client: 1, public: 2 };

/** Where files go when uploaded: website assets in the site library, everything else private. */
export const bucketFor = (v: Visibility) => (v === "public" ? "site-media" : "project-media");

/**
 * Can this asset move to a narrower visibility? Returns the reason it cannot,
 * or null when the change is safe. Website use blocks leaving Website; a sent
 * or approved proposal blocks becoming Internal.
 */
export function visibilityChangeBlocker(
  from: string,
  to: string,
  usage: { websiteUses: number; lockedProposalUses: number },
): string | null {
  if ((RANK[to] ?? 0) >= (RANK[from] ?? 0)) return null;
  if (from === "public" && usage.websiteUses > 0)
    return `Still used in ${usage.websiteUses} website or journal place${usage.websiteUses === 1 ? "" : "s"}. Swap it out first.`;
  if (to === "private" && usage.lockedProposalUses > 0)
    return `Attached to ${usage.lockedProposalUses} approved or sent proposal${usage.lockedProposalUses === 1 ? "" : "s"}, so it must stay client-shareable.`;
  return null;
}

/** Only client-shareable and website assets may appear in customer-facing documents. */
export const isCustomerSafe = (visibility: string, archived: boolean) =>
  !archived && (visibility === "client" || visibility === "public");

export function normalizeTags(tags: string[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const v = t.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);
    if (v && !out.includes(v)) out.push(v);
  }
  return out.slice(0, 20);
}

/** Text search over filename, description and tags. */
export function matchesMediaSearch(
  item: { filename: string; alt_text: string | null; description?: string | null; tags: string[] },
  query: string,
) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [item.filename, item.alt_text ?? "", item.description ?? "", ...item.tags]
    .join(" ")
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}
