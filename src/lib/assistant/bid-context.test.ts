import { describe, expect, it } from "vitest";
import { bidConversationNote, type AssistantContext } from "./context.server";

function context(status: string) {
  const rows = [
    { data: { estimate_version_id: "version-7", status: "OPEN" }, error: null },
    { data: { id: "version-7", estimate_id: "estimate-2", version_number: 7, status }, error: null },
  ];
  const calls: string[] = [];
  const supabase = { from: (table: string) => {
    calls.push(table);
    const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => rows.shift() };
    return chain;
  } };
  return { ctx: { supabase } as unknown as AssistantContext, calls };
}

describe("saved bid conversation context", () => {
  it("uses the linked version rather than guessing from a project name", async () => {
    const { ctx } = context("DRAFT");
    const note = await bidConversationNote(ctx, { id: "chat-1", owner_id: "person-1", title: "Bid", context_type: "estimate_version", context_id: "version-7" });
    expect(note).toContain("version_id=version-7");
    expect(note).toContain("estimate_id=estimate-2");
    expect(note).toContain("saved status=DRAFT");
  });
  it("preserves the locked Approved status and requires on-screen approval", async () => {
    const { ctx } = context("APPROVED");
    const note = await bidConversationNote(ctx, { id: "chat-1", owner_id: "person-1", title: "Bid", context_type: "estimate_version", context_id: "version-7" });
    expect(note).toContain("saved status=APPROVED");
    expect(note).toContain("locked versions must never be edited");
    expect(note).toContain("on-screen approval");
  });
  it("does not query or attach an unrelated general conversation", async () => {
    const { ctx, calls } = context("DRAFT");
    expect(await bidConversationNote(ctx, { id: "chat-1", owner_id: "person-1", title: "Chat", context_type: "project", context_id: "project-1" })).toBe("");
    expect(calls).toHaveLength(0);
  });
});