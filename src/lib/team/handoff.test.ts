import { describe, expect, it } from "vitest";
import { suggestOwners } from "./handoff";

const people = [
  { id: "me", name: "Dave", roles: ["owner_admin"], open: 0, overdue: 0 },
  { id: "pm1", name: "Janet", roles: ["project_manager"], open: 6, overdue: 2 },
  { id: "pm2", name: "Luis", roles: ["project_manager"], open: 3, overdue: 0 },
  { id: "s1", name: "Carlos", roles: ["sales_rep"], open: 0, overdue: 0 },
];

describe("suggestOwners", () => {
  it("puts role fit first, then the lighter workload", () => {
    expect(suggestOwners("project", people, "me").map((p) => p.id)).toEqual(["pm2", "pm1", "s1"]);
  });
  it("never suggests the person asking", () => {
    expect(suggestOwners("estimate", people, "me").map((p) => p.id)).not.toContain("me");
  });
});
