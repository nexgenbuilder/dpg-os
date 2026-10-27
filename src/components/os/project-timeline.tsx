import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { listProjectEventsFn } from "@/lib/events/events.functions";
import {
  buildRoadmap,
  eventHref,
  filterEvents,
  MODULE_LABELS,
  type EventModule,
  type TimelineEvent,
} from "@/lib/events/contract";
import { labelize, OsCard, OsEmpty, OsPill, OsSectionTitle, OsTabs, shortDate } from "@/components/os/os-ui";

type Bundle = Awaited<ReturnType<typeof listProjectEventsFn>>;

const MODULE_ORDER: EventModule[] = [
  "communication",
  "task",
  "activity",
  "estimate",
  "proposal",
  "media",
  "change_order",
  "materials",
  "ai",
  "team",
  "milestone",
  "opportunity",
];

const RANGES = [
  { id: "7", label: "7 days", days: 7 },
  { id: "30", label: "30 days", days: 30 },
  { id: "90", label: "90 days", days: 90 },
  { id: "all", label: "Everything", days: null },
] as const;

function EventRow({ event }: { event: TimelineEvent }) {
  const href = eventHref(event.ref);
  return (
    <li className="border-l-2 border-[var(--os-border)] pl-4">
      <div className="flex flex-wrap items-center gap-2">
        <OsPill label={MODULE_LABELS[event.module]} />
        <span className="text-xs text-muted-foreground">
          {shortDate(event.at)}
          {event.actorName ? ` · ${event.actorName}` : ""}
        </span>
      </div>
      <p className="mt-1 text-sm font-medium text-foreground">
        {href ? (
          <a href={href} className="text-accent hover:underline">
            {event.title}
          </a>
        ) : (
          event.title
        )}
      </p>
      {event.summary ? <p className="text-sm text-muted-foreground">{event.summary}</p> : null}
    </li>
  );
}

function RoadmapSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
      <ul className="mt-2 space-y-2">{children}</ul>
    </div>
  );
}

/**
 * Unified project timeline (History) and planned work (Roadmap), projected from
 * the existing records through the shared event contract. Read-only.
 */
export function ProjectTimeline({ projectId }: { projectId: string }) {
  const [view, setView] = useState("history");
  const [modules, setModules] = useState<EventModule[]>([]);
  const [actorId, setActorId] = useState("");
  const [range, setRange] = useState("30");

  const { data, isLoading, error } = useQuery({
    queryKey: ["project-events", projectId],
    queryFn: () => listProjectEventsFn({ data: { projectId } }),
  });

  const present = useMemo(() => {
    const kinds = new Set<EventModule>((data?.events ?? []).map((e) => e.module));
    return MODULE_ORDER.filter((m) => kinds.has(m));
  }, [data?.events]);

  const shown = useMemo(() => {
    const preset = RANGES.find((r) => r.id === range);
    const since = preset?.days ? new Date(Date.now() - preset.days * 86_400_000).toISOString() : null;
    return filterEvents(data?.events ?? [], {
      modules,
      actorId: actorId || null,
      since,
    });
  }, [data?.events, modules, actorId, range]);

  const roadmap = useMemo(
    () => buildRoadmap(data?.tasks ?? [], data?.milestones ?? [], new Date().toISOString()),
    [data?.tasks, data?.milestones],
  );

  const byDay = useMemo(() => {
    const groups = new Map<string, TimelineEvent[]>();
    for (const e of shown) {
      const day = e.at.slice(0, 10);
      const list = groups.get(day) ?? [];
      list.push(e);
      groups.set(day, list);
    }
    return [...groups.entries()];
  }, [shown]);

  const toggleModule = (m: EventModule) =>
    setModules((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));

  return (
    <div className="space-y-4">
      <OsTabs
        tabs={[
          { id: "history", label: "History" },
          { id: "roadmap", label: "Roadmap" },
        ]}
        active={view}
        onChange={setView}
      />

      {error ? (
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            The timeline could not be loaded: {(error as Error).message}
          </p>
        </OsCard>
      ) : null}

      {view === "history" ? (
        <OsCard>
          <OsSectionTitle>Everything that happened on this project</OsSectionTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Drawn from the records themselves — communications, tasks, bids, proposals, media,
            change orders, materials, Ask DPG actions and audit history. Nothing is entered twice.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={modules.length === 0}
              onClick={() => setModules([])}
              className={`rounded-full border px-3 py-1 text-xs ${modules.length === 0 ? "border-accent bg-accent text-accent-foreground" : "border-[var(--os-border)] text-muted-foreground"}`}
            >
              Everything
            </button>
            {present.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={modules.includes(m)}
                onClick={() => toggleModule(m)}
                className={`rounded-full border px-3 py-1 text-xs ${modules.includes(m) ? "border-accent bg-accent text-accent-foreground" : "border-[var(--os-border)] text-muted-foreground"}`}
              >
                {MODULE_LABELS[m]}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by person"
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
              className="rounded-md border border-[var(--os-border)] bg-transparent px-2 py-1.5 text-xs text-foreground"
            >
              <option value="">Everyone</option>
              {(data?.people ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by date range"
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="rounded-md border border-[var(--os-border)] bg-transparent px-2 py-1.5 text-xs text-foreground"
            >
              {RANGES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">
              {shown.length} event{shown.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="mt-5">
            {isLoading ? <p className="text-sm text-muted-foreground">Loading history…</p> : null}
            {!isLoading && shown.length === 0 ? <OsEmpty message="No events match these filters yet." /> : null}
            <div className="space-y-6">
              {byDay.map(([day, events]) => (
                <div key={day}>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {shortDate(day)}
                  </p>
                  <ul className="mt-3 space-y-4">
                    {events.map((e) => (
                      <EventRow key={e.id} event={e} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </OsCard>
      ) : null}

      {view === "roadmap" ? (
        <OsCard>
          <OsSectionTitle>What is planned, what needs a decision</OsSectionTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Planned milestones and tasks from the project record. Overdue work and missing dates or
            owners surface first.
          </p>
          {isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading plan…</p> : null}
          <div className="mt-5 space-y-5">
            {roadmap.overdue.length ? (
              <RoadmapSection title={`Overdue (${roadmap.overdue.length})`}>
                {roadmap.overdue.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm last:border-0">
                    <span className="text-foreground">{t.title}</span>
                    <OsPill label={`Due ${shortDate(t.due_at)}`} tone="warn" />
                  </li>
                ))}
              </RoadmapSection>
            ) : null}
            {roadmap.soon.length ? (
              <RoadmapSection title="Next two weeks">
                {roadmap.soon.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm last:border-0">
                    <span className="text-foreground">{t.title}</span>
                    <OsPill label={`Due ${shortDate(t.due_at)}`} />
                  </li>
                ))}
              </RoadmapSection>
            ) : null}
            {roadmap.undated.length || roadmap.unowned.length ? (
              <RoadmapSection title="Needs a decision">
                {roadmap.undated.map((t) => (
                  <li key={`d-${t.id}`} className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm last:border-0">
                    <span className="text-foreground">{t.title}</span>
                    <OsPill label="No due date" tone="warn" />
                  </li>
                ))}
                {roadmap.unowned
                  .filter((t) => t.due_at)
                  .map((t) => (
                    <li key={`u-${t.id}`} className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm last:border-0">
                      <span className="text-foreground">{t.title}</span>
                      <OsPill label="No owner" tone="warn" />
                    </li>
                  ))}
              </RoadmapSection>
            ) : null}
            {roadmap.undatedMilestones.length ? (
              <RoadmapSection title="Milestones to schedule">
                {roadmap.undatedMilestones.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm last:border-0">
                    <span className="text-foreground">{m.name}</span>
                    <OsPill label="No date" tone="warn" />
                  </li>
                ))}
              </RoadmapSection>
            ) : null}
            {roadmap.doneMilestones.length ? (
              <RoadmapSection title="Completed milestones">
                {roadmap.doneMilestones.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-2 text-sm last:border-0">
                    <span className="text-foreground">{m.name}</span>
                    <OsPill label={`Done ${shortDate(m.completed_at)}`} tone="good" />
                  </li>
                ))}
              </RoadmapSection>
            ) : null}
            {!roadmap.overdue.length &&
            !roadmap.soon.length &&
            !roadmap.undated.length &&
            !roadmap.unowned.length &&
            !roadmap.undatedMilestones.length &&
            !roadmap.doneMilestones.length &&
            !isLoading ? (
              <OsEmpty message="No milestones or tasks planned yet." />
            ) : null}
          </div>
        </OsCard>
      ) : null}
    </div>
  );
}

/** Kept for the labelize import used above; do not remove. */
void labelize;
