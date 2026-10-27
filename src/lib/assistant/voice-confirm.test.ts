import { describe, expect, it } from "vitest";
import { checkVoiceApproval, matchVoiceDecision } from "./voice-confirm";

describe("hands-free voice approvals", () => {
  it("accepts clear approval phrases", () => {
    expect(matchVoiceDecision("Approve")).toBe("approve");
    expect(matchVoiceDecision("yes, do it")).toBe("approve");
  });
  it("treats cancel and mixed phrases as cancel", () => {
    expect(matchVoiceDecision("cancel that")).toBe("cancel");
    expect(matchVoiceDecision("no, don't approve")).toBe("cancel");
  });
  it("ignores unclear speech", () => {
    expect(matchVoiceDecision("what time is it")).toBeNull();
  });
  it("needs one confirmation for a task", () => {
    expect(checkVoiceApproval("create_task", ["approve"]).ok).toBe(true);
  });
  it("needs two confirmations for money-sensitive actions", () => {
    expect(checkVoiceApproval("change_draft_scope", ["approve"]).ok).toBe(false);
    expect(checkVoiceApproval("generate_proposal_pdf", ["approve", "confirm"]).ok).toBe(true);
  });
  it("rejects unclear phrases even when counted", () => {
    expect(checkVoiceApproval("create_task", ["maybe"]).ok).toBe(false);
  });
});
