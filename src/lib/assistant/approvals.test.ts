import { describe, expect, it } from "vitest";
import { checkApproval, pendingApprovals, newBoundApprovals } from "./approvals";

const now = new Date("2026-10-27T12:00:00Z");
const base = { tool: "create_task", user_id: "u1", expires_at: "2026-10-27T12:10:00Z", used_at: null };
const exp = { tool: "create_task", userId: "u1" };

describe("Ask DPG approvals", () => {
  it("allows a fresh, unused approval by the requester", () => {
    expect(checkApproval(base, exp, now).ok).toBe(true);
  });
  it("rejects after 15 minutes", () => {
    expect(checkApproval({ ...base, expires_at: "2026-10-27T11:59:59Z" }, exp, now).ok).toBe(false);
  });
  it("rejects a second use", () => {
    expect(checkApproval({ ...base, used_at: "2026-10-27T11:58:00Z" }, exp, now).ok).toBe(false);
  });
  it("rejects another user", () => {
    expect(checkApproval({ ...base, user_id: "u2" }, exp, now).ok).toBe(false);
  });
  it("rejects a different tool", () => {
    expect(checkApproval({ ...base, tool: "generate_proposal_pdf" }, exp, now).ok).toBe(false);
  });
  it("rejects unknown requests", () => {
    expect(checkApproval(null, exp, now).ok).toBe(false);
  });
  it("finds waiting tool calls", () => {
    expect(
      pendingApprovals([{ parts: [{ type: "tool-create_task", state: "approval-requested", toolCallId: "c1" }, { type: "text" }] }]),
    ).toEqual([{ toolCallId: "c1", tool: "create_task" }]);
  });
});

import { latestMessageVersions } from "./message-versions";
describe("saved message versions", () => {
  it("keeps the first position and the latest content per message id", () => {
    const m = (id: string, text: string) => ({ id, role: "assistant", parts: [{ type: "text", text }] }) as never;
    const out = latestMessageVersions([m("a", "pending"), m("b", "x"), m("a", "approved")]);
    expect(out.map((x: { id: string }) => x.id)).toEqual(["a", "b"]);
    expect((out[0] as { parts: { text: string }[] }).parts[0]!.text).toBe("approved");
  });
});

it("binds arguments independent of object key order and rejects changed or legacy arguments",()=>{
  const args={version_id:"v1",rate:{unit:"SQFT",value:20},ids:["a","b"]};
  expect(checkApproval({...base,args},{...exp,args:{ids:["a","b"],rate:{value:20,unit:"SQFT"},version_id:"v1"}},now).ok).toBe(true);
  expect(checkApproval({...base,args},{...exp,args:{...args,version_id:"v2"}},now).ok).toBe(false);
  expect(checkApproval(base,{...exp,args},now).ok).toBe(false);
});
it("does not re-register old or user-injected approval parts",()=>{
  const part=(id:string)=>({type:"tool-create_task",state:"approval-requested",toolCallId:id,input:{title:"test"}});
  expect(newBoundApprovals([{role:"assistant",parts:[part("old"),part("new")]},{role:"user",parts:[part("injected")]}],[{parts:[part("old")]}])).toEqual([{toolCallId:"new",tool:"create_task",args:{title:"test"}}]);
});
