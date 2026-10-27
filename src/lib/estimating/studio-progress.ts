export const STUDIO_STEPS = ["Discovery", "Scope", "Pricing", "Review", "Proposal"] as const;
export type StudioStage = (typeof STUDIO_STEPS)[number];

/** A read-only view of saved work, never an approval or pricing validator. */
export function studioProgress(input: {
  status: string;
  scopeCount: number;
  lineCount: number;
  sellingPrice: number;
}): { stage: StudioStage; index: number; note: string } {
  if (["APPROVED", "SENT", "ACCEPTED"].includes(input.status))
    return { stage: "Proposal", index: 4, note: input.status === "ACCEPTED" ? "Accepted · ready for project handoff" : input.status === "SENT" ? "Sent · awaiting customer decision" : "Approved · ready for branded proposal" };
  if (["IN_REVIEW", "REJECTED", "SUPERSEDED"].includes(input.status))
    return { stage: "Review", index: 3, note: input.status === "REJECTED" ? "Rejected · locked version" : input.status === "SUPERSEDED" ? "Superseded · preserved in history" : "Internal review · editable with audit trail" };
  if (input.scopeCount === 0)
    return { stage: "Discovery", index: 0, note: "Draft · no scope recorded" };
  if (input.lineCount === 0)
    return { stage: "Scope", index: 1, note: `${input.scopeCount} scopes · no cost lines recorded` };
  return { stage: "Pricing", index: 2, note: input.sellingPrice > 0 && Number.isFinite(input.sellingPrice) ? "Price saved · not yet in internal review" : "Cost lines recorded · selling price not saved" };
}