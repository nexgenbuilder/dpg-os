import type { UIMessage } from "ai";

/**
 * Messages are stored append-only. When a message is updated (for example an
 * approval card that was later approved), a newer copy with the same id is
 * appended; keep the first position and the latest content.
 */
export function latestMessageVersions(rows: UIMessage[]): UIMessage[] {
  const order: string[] = [];
  const latest = new Map<string, UIMessage>();
  for (const m of rows) {
    if (!m || typeof m.id !== "string") continue;
    if (!latest.has(m.id)) order.push(m.id);
    latest.set(m.id, m);
  }
  return order.map((id) => latest.get(id)!);
}
