/** Rules for approving voice-proposed actions by speech (hands-free mode). Pure, shared by browser and server. */
export type VoiceDecision = "approve" | "cancel";

/** Actions that change money-related records need a second spoken confirmation. */
export const SENSITIVE_VOICE_TOOLS = new Set(["change_draft_scope", "generate_proposal_pdf"]);

const CANCEL = /\b(cancel|stop|don'?t|do not|no(?!w)|nope|never ?mind|wait|hold on)\b/i;
const APPROVE = /\b(approve|approved|confirm|confirmed|yes,? do it|go ahead|do it)\b/i;

/** Returns a decision only for a clear phrase; anything mixed or unclear is ignored. Cancel wins over approve. */
export function matchVoiceDecision(text: string): VoiceDecision | null {
  const t = text.trim();
  if (!t || t.length > 200) return null;
  if (CANCEL.test(t)) return "cancel";
  if (APPROVE.test(t)) return "approve";
  return null;
}

export function confirmationsNeeded(tool: string) {
  return SENSITIVE_VOICE_TOOLS.has(tool) ? 2 : 1;
}

/** Server check: every phrase must be a clear approval and there must be enough of them. */
export function checkVoiceApproval(tool: string, phrases: string[]): { ok: true } | { ok: false; message: string } {
  if (phrases.length < confirmationsNeeded(tool)) return { ok: false, message: "This action needs a second spoken confirmation." };
  if (!phrases.every((p) => matchVoiceDecision(p) === "approve")) return { ok: false, message: "The spoken confirmation was not clear." };
  return { ok: true };
}
