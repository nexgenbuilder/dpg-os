/**
 * Shared project-event contract (CRM 2.0 blueprint, workstream "Project Timeline & Intelligence").
 *
 * One normalized event shape projected from the existing CRM records — communications,
 * activities, tasks, audit events, estimates and versions, proposals, media, change orders,
 * materials, milestones and Ask DPG actions. This is an adapter over the real records, never
 * a second history store: nothing here writes history, and permissions stay on the
 * underlying tables.
 */

export type EventModule =
  | "communication"
  | "task"
  | "activity"
  | "estimate"
  | "proposal"
  | "media"
  | "change_order"
  | "materials"
  | "ai"
  | "team"
  | "milestone"
  | "opportunity";

export type EventRef = { type: string; id: string; label?: string | null };

export type TimelineEvent = {
  /** Stable id — `${module}:${sourceRowId}:${subtype?}` — deduplication keys on this. */
  id: string;
  /** ISO timestamp the event happened. */
  at: string;
  module: EventModule;
  /** Specific event type, e.g. "estimate.version_approved". */
  type: string;
  title: string;
  summary: string | null;
  actorId: string | null;
  actorName: string | null;
  /** Primary record the event is about; the UI links here. */
  ref: EventRef | null;
};

export const MODULE_LABELS: Record<EventModule, string> = {
  communication: "Communications",
  task: "Tasks",
  activity: "Activity",
  estimate: "Estimates",
  proposal: "Proposals",
  media: "Media",
  change_order: "Change orders",
  materials: "Materials",
  ai: "Ask DPG",
  team: "Team & audit",
  milestone: "Milestones",
  opportunity: "Opportunities",
};

/** URL a timeline event links to; null when the source is not directly openable. */
export function eventHref(ref: EventRef | null): string | null {
  if (!ref || !ref.id) return null;
  switch (ref.type) {
    case "estimate":
    case "estimate_version":
      return `/os/estimating/${ref.id}`;
    case "project":
      return `/os/projects/${ref.id}`;
    case "project_changes":
      return `/os/projects/${ref.id}?view=changes`;
    case "project_materials":
      return `/os/projects/${ref.id}?view=materials`;
    case "opportunity":
      return `/os/opportunities/${ref.id}`;
    case "contact":
      return `/os/contacts/${ref.id}`;
    case "media":
      return "/os/media";
    case "communication":
      return "/os/communications";
    case "team_thread":
      return `/os/messages?thread=${ref.id}`;
    case "task":
      return "/os/tasks";
    default:
      return null;
  }
}

/** Deduplicates events by id, keeping the first copy of each. */
export function mergeEvents(events: TimelineEvent[]): TimelineEvent[] {
  const seen = new Set<string>();
  const out: TimelineEvent[] = [];
  for (const e of events) {
    if (!e || !e.id || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
  }
  return out;
}

/** Newest first; ties broken by id for a stable order. */
export function sortEvents(events: TimelineEvent[]): TimelineEvent[] {
  return [...events].sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
}

export type EventFilters = {
  modules?: EventModule[];
  actorId?: string | null;
  since?: string | null;
  until?: string | null;
  search?: string | null;
};

/** Applies timeline filters. Empty/null filter values mean "no restriction". */
export function filterEvents(events: TimelineEvent[], filters: EventFilters): TimelineEvent[] {
  const modules = filters.modules && filters.modules.length > 0 ? new Set(filters.modules) : null;
  const search = filters.search?.trim().toLowerCase() || null;
  const since = filters.since ? Date.parse(filters.since) : null;
  const until = filters.until ? Date.parse(filters.until) : null;
  return events.filter((e) => {
    if (modules && !modules.has(e.module)) return false;
    if (filters.actorId && e.actorId !== filters.actorId) return false;
    const at = Date.parse(e.at);
    if (since !== null && Number.isFinite(since) && at < since) return false;
    if (until !== null && Number.isFinite(until) && at > until) return false;
    if (search && !`${e.title} ${e.summary ?? ""}`.toLowerCase().includes(search)) return false;
    return true;
  });
}

/** Truncates helper text the same way everywhere. */
export function clip(value: string | null | undefined, max = 160): string | null {
  if (!value) return null;
  const text = value.trim();
  if (!text) return null;
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

// ---------------------------------------------------------------------------
// Roadmap view: planned work, computed read-only from tasks and milestones.
// ---------------------------------------------------------------------------

export type RoadmapTask = {
  id: string;
  title: string;
  status: string;
  due_at: string | null;
  assigned_to: string | null;
};

export type RoadmapMilestone = {
  id: string;
  name: string;
  due_date: string | null;
  completed_at: string | null;
};

export type RoadmapGroups = {
  overdue: RoadmapTask[];
  soon: RoadmapTask[];
  undated: RoadmapTask[];
  unowned: RoadmapTask[];
  undatedMilestones: RoadmapMilestone[];
  doneMilestones: RoadmapMilestone[];
};

const SOON_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Groups planned work for the Roadmap view: overdue tasks, work due in the next
 * two weeks, tasks missing a due date or an owner, milestones without a date,
 * and completed milestones. Pure and deterministic.
 */
export function buildRoadmap(
  tasks: RoadmapTask[],
  milestones: RoadmapMilestone[],
  nowIso: string,
): RoadmapGroups {
  const now = Date.parse(nowIso);
  const open = tasks.filter((t) => t.status !== "COMPLETED" && t.status !== "CANCELLED");
  const groups: RoadmapGroups = {
    overdue: [],
    soon: [],
    undated: [],
    unowned: [],
    undatedMilestones: [],
    doneMilestones: [],
  };
  for (const t of open) {
    const due = t.due_at ? Date.parse(t.due_at) : null;
    if (due !== null && Number.isFinite(due) && due < now) groups.overdue.push(t);
    else if (due !== null && Number.isFinite(due) && due <= now + SOON_MS) groups.soon.push(t);
    else if (due === null || !Number.isFinite(due)) groups.undated.push(t);
    if (!t.assigned_to) groups.unowned.push(t);
  }
  groups.overdue.sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)));
  groups.soon.sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)));
  for (const m of milestones) {
    if (m.completed_at) groups.doneMilestones.push(m);
    else if (!m.due_date) groups.undatedMilestones.push(m);
  }
  return groups;
}
