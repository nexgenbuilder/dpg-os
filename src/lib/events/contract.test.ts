import { describe, expect, it } from "vitest";

import {
  buildRoadmap,
  clip,
  eventHref,
  filterEvents,
  mergeEvents,
  sortEvents,
  type TimelineEvent,
} from "./contract";

const ev = (over: Partial<TimelineEvent> & { id: string; at: string }): TimelineEvent => ({
  module: "communication",
  type: "communication.logged",
  title: "Event",
  summary: null,
  actorId: null,
  actorName: null,
  ref: null,
  ...over,
});

describe("mergeEvents", () => {
  it("keeps the first copy of a duplicate id and drops empties", () => {
    const merged = mergeEvents([
      ev({ id: "task:1:created", at: "2026-01-02T00:00:00Z", title: "first" }),
      ev({ id: "task:1:created", at: "2026-01-02T00:00:00Z", title: "second" }),
      ev({ id: "task:2:completed", at: "2026-01-03T00:00:00Z" }),
    ]);
    expect(merged.map((e) => e.id)).toEqual(["task:1:created", "task:2:completed"]);
    expect(merged[0]?.title).toBe("first");
  });
});

describe("sortEvents", () => {
  it("orders newest first with a stable tie-break", () => {
    const sorted = sortEvents([
      ev({ id: "a", at: "2026-01-01T00:00:00Z" }),
      ev({ id: "c", at: "2026-01-02T00:00:00Z" }),
      ev({ id: "b", at: "2026-01-02T00:00:00Z" }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["c", "b", "a"]);
  });
});

describe("filterEvents", () => {
  const events = [
    ev({ id: "1", at: "2026-03-01T10:00:00Z", module: "communication", actorId: "u1", title: "Call with Dana" }),
    ev({ id: "2", at: "2026-03-10T10:00:00Z", module: "estimate", actorId: "u2", title: "Draft v2 created", summary: "patio scope" }),
    ev({ id: "3", at: "2026-04-01T10:00:00Z", module: "media", actorId: "u1", title: "Photo added" }),
  ];

  it("filters by module", () => {
    expect(filterEvents(events, { modules: ["estimate"] }).map((e) => e.id)).toEqual(["2"]);
  });

  it("filters by actor", () => {
    expect(filterEvents(events, { actorId: "u1" }).map((e) => e.id)).toEqual(["1", "3"]);
  });

  it("filters by date range inclusively", () => {
    const out = filterEvents(events, { since: "2026-03-01T00:00:00Z", until: "2026-03-31T23:59:59Z" });
    expect(out.map((e) => e.id)).toEqual(["1", "2"]);
  });

  it("filters by search text across title and summary", () => {
    expect(filterEvents(events, { search: "patio" }).map((e) => e.id)).toEqual(["2"]);
  });

  it("returns everything when no filter is set", () => {
    expect(filterEvents(events, {})).toHaveLength(3);
  });
});

describe("eventHref", () => {
  it("maps known record types to routes", () => {
    expect(eventHref({ type: "estimate", id: "e1" })).toBe("/os/estimating/e1");
    expect(eventHref({ type: "project_changes", id: "p1" })).toBe("/os/projects/p1?view=changes");
    expect(eventHref({ type: "media", id: "m1" })).toBe("/os/media");
  });

  it("returns null for unknown types and missing ids", () => {
    expect(eventHref({ type: "mystery", id: "x" })).toBeNull();
    expect(eventHref({ type: "estimate", id: "" })).toBeNull();
    expect(eventHref(null)).toBeNull();
  });
});

describe("clip", () => {
  it("trims and truncates long text", () => {
    expect(clip("  hi  ")).toBe("hi");
    expect(clip("x".repeat(200), 10)).toBe("xxxxxxxxx…");
    expect(clip("   ")).toBeNull();
    expect(clip(null)).toBeNull();
  });
});

describe("buildRoadmap", () => {
  const now = "2026-10-27T12:00:00Z";
  const tasks = [
    { id: "t1", title: "Overdue inspection", status: "OPEN", due_at: "2026-10-20T00:00:00Z", assigned_to: "u1" },
    { id: "t2", title: "Due next week", status: "OPEN", due_at: "2026-11-02T00:00:00Z", assigned_to: null },
    { id: "t3", title: "Someday task", status: "OPEN", due_at: null, assigned_to: "u2" },
    { id: "t4", title: "Done task", status: "COMPLETED", due_at: "2026-10-01T00:00:00Z", assigned_to: "u1" },
  ];
  const milestones = [
    { id: "m1", name: "No date yet", due_date: null, completed_at: null },
    { id: "m2", name: "Framing", due_date: "2026-10-30", completed_at: null },
    { id: "m3", name: "Permits", due_date: "2026-09-01", completed_at: "2026-09-02" },
  ];

  it("groups overdue, soon, undated and unowned work", () => {
    const groups = buildRoadmap(tasks, milestones, now);
    expect(groups.overdue.map((t) => t.id)).toEqual(["t1"]);
    expect(groups.soon.map((t) => t.id)).toEqual(["t2"]);
    expect(groups.undated.map((t) => t.id)).toEqual(["t3"]);
    expect(groups.unowned.map((t) => t.id)).toEqual(["t2"]);
    expect(groups.undatedMilestones.map((m) => m.id)).toEqual(["m1"]);
    expect(groups.doneMilestones.map((m) => m.id)).toEqual(["m3"]);
  });

  it("ignores completed tasks entirely", () => {
    const groups = buildRoadmap(tasks, [], now);
    expect([...groups.overdue, ...groups.soon, ...groups.undated].map((t) => t.id)).not.toContain("t4");
  });
});
