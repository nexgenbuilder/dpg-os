/** Rules for one-time, expiring approvals of Ask DPG write actions. */
export const APPROVAL_WINDOW_MINUTES = 15;

export type ApprovalRequestRow = {
  tool: string;
  user_id: string;
  expires_at: string;
  used_at: string | null;
  args?: unknown;
};

export type ApprovalCheck = { ok: true } | { ok: false; message: string };

export function checkApproval(
  row: ApprovalRequestRow | null,
  expected: { tool: string; userId: string; args?: unknown },
  now: Date = new Date(),
): ApprovalCheck {
  if (!row) return { ok: false, message: "This approval could not be verified. Ask again and approve the new card." };
  if (row.user_id !== expected.userId) return { ok: false, message: "Only the person who asked can approve this action." };
  if (row.tool !== expected.tool) return { ok: false, message: "This approval belongs to a different action." };
  if (expected.args !== undefined && (!row.args || !sameApprovalArgs(row.args,expected.args))) return {ok:false,message:"The approved arguments are missing or changed. Ask again for a new approval."};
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

/** JSON structural equality; JSONB may reorder object keys. Arrays retain order. */
export function sameApprovalArgs(a:unknown,b:unknown):boolean {
  if(a===b)return true;
  if(a===null||b===null||typeof a!=="object"||typeof b!=="object")return false;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>sameApprovalArgs(x,b[i]));
  const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
  const keys=Object.keys(x);
  return keys.length===Object.keys(y).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(y,k)&&sameApprovalArgs(x[k],y[k]));
}

/** Only new assistant tool calls emitted by this response may be recorded as pending. */
export function newBoundApprovals(messages:{role?:unknown;parts?:unknown[]}[],incoming:{parts?:unknown[]}[]) {
  const seen=new Set(incoming.flatMap(m=>(m.parts??[]).map(p=>(p as PartLike|null)?.toolCallId)));
  const out:{toolCallId:string;tool:string;args:Record<string,unknown>}[]=[];
  for(const m of messages){
    if(m.role!=="assistant")continue;
    for(const raw of m.parts??[]){
      const p=raw as (PartLike&{input?:unknown})|null;
      if(!p||p.state!=="approval-requested"||typeof p.toolCallId!=="string"||seen.has(p.toolCallId)||typeof p.type!=="string"||!p.type.startsWith("tool-")||!p.input||typeof p.input!=="object"||Array.isArray(p.input))continue;
      seen.add(p.toolCallId);
      out.push({toolCallId:p.toolCallId,tool:p.type.slice(5),args:p.input as Record<string,unknown>});
    }
  }
  return out;
}
