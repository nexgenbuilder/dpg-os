/** Pure helpers for internal team messaging. Database rules enforce access; these shape the UI. */

export type ThreadKind = "DM" | "GROUP" | "RECORD";

export type Person = { id: string; full_name: string };

/** Same key the database uses so a pair of people only ever has one direct thread. */
export function dmKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/** Name shown for a conversation in the list. */
export function threadTitle(
  t: { kind: string; title: string | null; related_label: string | null; dm_key: string | null },
  me: string,
  people: Map<string, string>,
): string {
  if (t.kind === "DM" && t.dm_key) {
    const other = t.dm_key.split(":").find((id) => id !== me) ?? me;
    return people.get(other) ?? "Direct message";
  }
  return t.related_label ?? t.title ?? "Conversation";
}

/** Messages newer than the reader's last read point, written by someone else and not removed. */
export function unreadCount(
  messages: { author_id: string; created_at: string; deleted_at: string | null }[],
  lastReadAt: string,
  me: string,
): number {
  const since = Date.parse(lastReadAt);
  return messages.filter((m) => m.author_id !== me && !m.deleted_at && Date.parse(m.created_at) > since).length;
}

/** Finds @First or @First Last mentions of known teammates in a message body. */
export function findMentions(body: string, people: Person[]): string[] {
  const lower = body.toLowerCase();
  const out = new Set<string>();
  const sorted = [...people].sort((a, b) => b.full_name.length - a.full_name.length);
  for (const p of sorted) {
    const full = p.full_name.toLowerCase();
    const first = full.split(" ")[0] ?? "";
    const re = (s: string) => new RegExp(`@${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`);
    if ((full && re(full).test(lower)) || (first.length > 1 && re(first).test(lower))) out.add(p.id);
  }
  return [...out];
}

/** Only the author may edit or remove; removed messages stay removed. */
export function canEditMessage(m: { author_id: string; deleted_at: string | null }, me: string): boolean {
  return m.author_id === me && !m.deleted_at;
}

/** Groups reactions into emoji → count plus whether I reacted. */
export function groupReactions(rows: { emoji: string; user_id: string }[], me: string) {
  const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const r of rows) {
    const g = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    g.count += 1;
    if (r.user_id === me) g.mine = true;
    map.set(r.emoji, g);
  }
  return [...map.values()];
}

export const DECISION_LABEL = "Team decision, not a customer approval";

/** Build a follow-up task draft from a team message. Only project/opportunity links carry over to tasks. */
export function taskDraftFromMessage(
  body: string,
  thread: { related_type: string | null; related_id: string | null; related_label: string | null },
): { title: string; description: string; related_type: string | null; related_id: string | null; related_label: string | null } {
  const clean = body.replace(/\s+/g, " ").trim();
  const title = clean.length > 80 ? `${clean.slice(0, 79)}…` : clean;
  const linkable = thread.related_type === "project" || thread.related_type === "opportunity";
  return {
    title: title || "Follow up",
    description: `From team message: ${clean}`.slice(0, 2000),
    related_type: linkable ? thread.related_type : null,
    related_id: linkable ? thread.related_id : null,
    related_label: linkable ? thread.related_label : null,
  };
}
