import { describe, expect, it } from "vitest";
import { taskDraftFromMessage } from "./team";

describe("taskDraftFromMessage", () => {
  it("links project threads to the task", () => {
    const d = taskDraftFromMessage("Order  pavers", { related_type: "project", related_id: "p1", related_label: "Alvarez" });
    expect(d.title).toBe("Order pavers");
    expect(d.related_id).toBe("p1");
  });
  it("drops links tasks can't hold", () => {
    const d = taskDraftFromMessage("x", { related_type: "estimate", related_id: "e1", related_label: "Bid" });
    expect(d.related_type).toBeNull();
  });
  it("shortens long titles to 80 characters", () => {
    expect(taskDraftFromMessage("a".repeat(200), { related_type: null, related_id: null, related_label: null }).title).toHaveLength(80);
  });
});
