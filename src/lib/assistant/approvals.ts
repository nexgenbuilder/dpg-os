/** Rules for one-time, expiring approvals of Ask DPG write actions. */
export const APPROVAL_WINDOW_MINUTES = 15;

export type ApprovalRequestRow = {
  tool: string;
  user_id: string;
  expires_at: string;
  used_at: string | null;
};

export type ApprovalCheck = { ok: true } | { ok: false; message: string };

export function checkApproval(
  row: ApprovalRequestRow | null,
  expected: { tool: string; userId: string },
  now: Date = new Date(),
): ApprovalCheck {
  if (!row) return { ok: false, message: "This approval could not be verified. Ask again and approve the new card." };
  if (row.user_id !== expected.userId) return { ok: false, message: "Only the person who asked can approve this action." };
  if (row.tool !== expected.tool) return { ok: false, message: "This approval belongs to a different action." };
  if (row.used_at) return { ok: false, message: "This action was already approved and carried out once. It will not run again." };
  if (new Date(row.expires_at).getTime() <= now.getTime())
    return { ok: false, message: `This approval expired after ${APPROVAL_WINDOW_MINUTES} minutes. Ask again so the details can be re-checked.` };
  return { ok: true };
}

type PartLike = { type?: unknown; state?: unknown; toolCallId?: unknown };

/** Tool calls in these messages that are waiting for approval. */
export function pendingApprovals(messages: { parts?: unknown[] }[]): { toolCallId: string; tool: string }[] {
  const out: { toolCallId: string; tool: string }[] = [];
  for (const m of messages) {
    for (const raw of m.parts ?? []) {
      const p = raw as PartLike;
      if (p.state !== "approval-requested" || typeof p.toolCallId !== "string" || typeof p.type !== "string") continue;
      if (!p.type.startsWith("tool-")) continue;
      out.push({ toolCallId: p.toolCallId, tool: p.type.slice(5) });
    }
  }
  return out;
}
