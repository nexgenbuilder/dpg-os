export type ShareStatus = "sent" | "viewed" | "approved" | "changes_requested" | "expired";

export function nextStatusOnView(current: ShareStatus): ShareStatus {
  return current === "sent" ? "viewed" : current;
}

export function isShareLinkExpired(expiresAtIso: string, now = new Date()): boolean {
  return new Date(expiresAtIso).getTime() <= now.getTime();
}

export function canClientDecide(status: ShareStatus, expiresAtIso: string, now = new Date()): boolean {
  if (isShareLinkExpired(expiresAtIso, now)) return false;
  return status === "sent" || status === "viewed";
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}