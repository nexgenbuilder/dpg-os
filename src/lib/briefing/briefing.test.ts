import { describe, expect, it } from "vitest";
import { buildBriefing, resolveSince, type BriefingInput } from "./briefing";

const now = Date.parse("2026-10-27T15:00:00Z");
const base: BriefingInput = {
  now, since: now - 86_400_000, userId: "me", roles: ["field"],
  tasks: [], notifications: [], threads: [], decisions: [], leads: [], invoices: [], projects: [], opportunities: [],
};

describe("briefing", () => {
  it("defaults to the last 24 hours without a known visit", () => {
    expect(resolveSince(null, now)).toBe(now - 86_400_000);
  });
  it("caps catch-up at 30 days", () => {
    expect(resolveSince("2020-01-01T00:00:00Z", now)).toBe(now - 30 * 86_400_000);
  });
  it("marks my overdue tasks urgent and ignores others' tasks", () => {
    const b = buildBriefing({ ...base, tasks: [
      { id: "1", title: "Mine", due_at: "2026-10-26T00:00:00Z", created_at: "2026-10-01T00:00:00Z", assigned_to: "me", related_label: null },
      { id: "2", title: "Theirs", due_at: "2026-10-26T00:00:00Z", created_at: "2026-10-01T00:00:00Z", assigned_to: "x", related_label: null },
    ] });
    expect(b.sections[0]?.items.map((i) => [i.label, i.tone])).toEqual([["Mine", "urgent"]]);
  });
  it("shows lead follow-ups only to sales roles", () => {
    const leads = [{ id: "l", first_name: "A", last_name: "B", created_at: "2026-10-27T10:00:00Z", assigned_to: "me", next_action: "Call", next_action_at: "2026-10-26T00:00:00Z" }];
    expect(buildBriefing({ ...base, leads }).sections.find((s) => s.key === "sales")).toBeUndefined();
    expect(buildBriefing({ ...base, roles: ["sales_rep"], leads }).sections.find((s) => s.key === "sales")?.items).toHaveLength(1);
  });
  it("counts only things newer than the last visit", () => {
    const b = buildBriefing({ ...base, notifications: [
      { title: "new", body: null, created_at: "2026-10-27T12:00:00Z", is_read: false, link_path: null, event_type: "mention" },
      { title: "old", body: null, created_at: "2026-10-20T12:00:00Z", is_read: true, link_path: null, event_type: "x" },
    ] });
    expect(b.sinceCounts.notifications).toBe(1);
  });
});
