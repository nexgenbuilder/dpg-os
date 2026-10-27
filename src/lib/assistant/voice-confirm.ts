/** Rules for approving voice-proposed actions by speech (hands-free mode). Pure, shared by browser and server. */
export type VoiceDecision = "approve" | "cancel";

/** Actions that change money-related records need a second spoken confirmation. */
export const SENSITIVE_VOICE_TOOLS = new Set(["change_draft_scope", "add_cost_line", "generate_proposal_pdf", "update_media"]);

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

export type HandsFreeCommand = "on" | "off";
const HF = /\bhands[\s-]?free\b/i;
/** Spoken request to switch hands-free mode. Turning off wins; anything else returns null. */
export function matchHandsFreeCommand(text: string): HandsFreeCommand | null {
  const t = text.trim();
  if (!t || t.length > 160 || !HF.test(t)) return null;
  if (/\b(turn|switch|shut)\s+(it\s+)?off\b|\b(stop|disable|end|exit|no more|without)\b/i.test(t) || /\boff\b/i.test(t)) return "off";
  if (/\b(turn|switch|put)\s+(it\s+)?on\b|\b(enable|activate|start|use|go|on)\b/i.test(t)) return "on";
  return null;
}
/** A short, clear yes confirming a hands-free request. */
export function isPlainYes(text: string) {
  const t = text.trim();
  return t.length <= 60 && !CANCEL.test(t) && /\b(yes|yeah|yep|confirm|confirmed|turn it on|do it|go ahead)\b/i.test(t);
}
