export type MediaVisibility = "private" | "client" | "public";

export type RecordMediaKind = "estimate_version" | "invoice";

export type RecordMediaEntry = {
  id: string;
  media_id: string;
  caption: string | null;
  sort_order: number;
  visibility: string;
  title?: string | null;
  url?: string | null;
};

const LOCKED_ESTIMATE_STATUSES = new Set([
  "APPROVED",
  "SENT",
  "SUPERSEDED",
  "ACCEPTED",
  "REJECTED",
]);

/** Only Client-shareable ('client') or Website ('public') photos may appear in customer documents. */
export function isCustomerSafeVisibility(visibility: string | null | undefined): boolean {
  return visibility === "client" || visibility === "public";
}

/** Filter attached photos to customer-safe items and preserve explicit display order. */
export function filterCustomerSafeRecordMedia<T extends { visibility: string; sort_order: number }>(
  items: readonly T[],
): T[] {
  return items
    .filter((item) => isCustomerSafeVisibility(item.visibility))
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** Locked or sent estimate versions keep the photos they had when frozen. */
export function canMutateEstimateVersionMedia(status: string | null | undefined): boolean {
  if (!status) return false;
  return !LOCKED_ESTIMATE_STATUSES.has(status.toUpperCase());
}

export type ComparisonPhotoRef = {
  id: string;
  project_id: string | null;
  visibility: string;
};

/** Both photos in a before/after pair must be distinct and belong to the same project. */
export function validateBeforeAfterPair(
  before: ComparisonPhotoRef | null | undefined,
  after: ComparisonPhotoRef | null | undefined,
  projectId: string,
): { ok: true } | { ok: false; error: string } {
  if (!projectId) return { ok: false, error: "Choose a project first." };
  if (!before || !after) return { ok: false, error: "Choose both a before and an after photo." };
  if (before.id === after.id) {
    return { ok: false, error: "Before and after photos must be two different images." };
  }
  if (before.project_id !== projectId || after.project_id !== projectId) {
    return { ok: false, error: "Before and after photos must belong to the same project." };
  }
  return { ok: true };
}

const VISIBILITY_RANK: Record<MediaVisibility, number> = {
  private: 0,
  client: 1,
  public: 2,
};

/** A before/after pair inherits the stricter visibility of its two photos. */
export function effectiveComparisonVisibility(
  beforeVis: string | null | undefined,
  afterVis: string | null | undefined,
): MediaVisibility {
  const a: MediaVisibility =
    beforeVis === "public" || beforeVis === "client" ? beforeVis : "private";
  const b: MediaVisibility = afterVis === "public" || afterVis === "client" ? afterVis : "private";
  return VISIBILITY_RANK[a] <= VISIBILITY_RANK[b] ? a : b;
}