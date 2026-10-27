import { describe, expect, it } from "vitest";

import { canEditMessage, dmKey, findMentions, groupReactions, threadTitle, unreadCount } from "./team";

const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";

describe("team messaging rules", () => {
  it("a pair of people always gets the same direct thread key", () => {
    expect(dmKey(A, B)).toBe(dmKey(B, A));
    expect(dmKey(A, B)).toBe(`${A}:${B}`);
  });

  it("unread counts only others' messages after my last read, excluding removed", () => {
    const msgs = [
      { author_id: B, created_at: "2026-10-27T10:00:00Z", deleted_at: null },
      { author_id: B, created_at: "2026-10-27T12:00:00Z", deleted_at: null },
      { author_id: A, created_at: "2026-10-27T12:30:00Z", deleted_at: null },
      { author_id: B, created_at: "2026-10-27T13:00:00Z", deleted_at: "2026-10-27T13:05:00Z" },
    ];
    expect(unreadCount(msgs, "2026-10-27T11:00:00Z", A)).toBe(1);
  });

  it("finds mentions by full or first name", () => {
    const people = [{ id: A, full_name: "Dave Garcia" }, { id: B, full_name: "Eduardo Reyes" }];
    expect(findMentions("@Dave Garcia can you check? cc @eduardo", people).sort()).toEqual([A, B].sort());
    expect(findMentions("email dave@example.com", people)).toEqual([]);
  });

  it("only the author can edit, and never a removed message", () => {
    expect(canEditMessage({ author_id: A, deleted_at: null }, A)).toBe(true);
    expect(canEditMessage({ author_id: A, deleted_at: null }, B)).toBe(false);
    expect(canEditMessage({ author_id: A, deleted_at: "2026-10-27T00:00:00Z" }, A)).toBe(false);
  });

  it("names a direct message after the other person", () => {
    const people = new Map([[B, "Eduardo Reyes"]]);
    expect(threadTitle({ kind: "DM", title: null, related_label: null, dm_key: dmKey(A, B) }, A, people)).toBe("Eduardo Reyes");
  });

  it("groups reactions", () => {
    expect(groupReactions([{ emoji: "👍", user_id: A }, { emoji: "👍", user_id: B }], A)).toEqual([{ emoji: "👍", count: 2, mine: true }]);
  });
});
