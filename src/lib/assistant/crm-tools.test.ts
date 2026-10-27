import { describe, expect, it } from "vitest";
import { isPlainYes, matchHandsFreeCommand, confirmationsNeeded } from "./voice-confirm";
import { cleanEmail, projectTypes, rankMatches } from "./tools.server";

describe("hands-free by voice", () => {
  it("turns on", () => expect(matchHandsFreeCommand("turn on hands-free")).toBe("on"));
  it("activate hands free mode", () => expect(matchHandsFreeCommand("activate hands free mode")).toBe("on"));
  it("turns off", () => expect(matchHandsFreeCommand("turn off hands-free")).toBe("off"));
  it("ignores unrelated", () => expect(matchHandsFreeCommand("turn on the lights")).toBeNull());
  it("yes confirms, no does not", () => {
    expect(isPlainYes("yes")).toBe(true);
    expect(isPlainYes("no, don't")).toBe(false);
  });
});

describe("new CRM tools", () => {
  it("customer creation needs one confirmation, scope change two", () => {
    expect(confirmationsNeeded("create_customer")).toBe(1);
    expect(confirmationsNeeded("change_draft_scope")).toBe(2);
  });
  it("flags duplicate by email and phone", () => {
    const m = rankMatches(
      [{ id: "1", kind: "contact", first_name: "Ana", last_name: "Lee", email: "ana@x.com", phone: "(555) 123-4567" }],
      "Someone Else", "ANA@x.com", "",
    );
    expect(m[0]?.exact).toBe(true);
    expect(rankMatches([{ id: "1", kind: "lead", first_name: "B", last_name: "C", phone: "555-123-4567" }], "X Y", "", "5551234567")[0]?.exact).toBe(true);
  });
  it("cleans inputs", () => {
    expect(cleanEmail("not-an-email")).toBeNull();
    expect(projectTypes(["pool", "outdoor kitchen", "spaceship"])).toEqual(["POOL", "OUTDOOR_KITCHEN"]);
  });
});
