/** Finds short, citable passages in bid documents. Pure: no AI, no database. */
export type DocText = { id: string; title: string; kind: string; content_text: string | null };
export type Passage = { documentId: string; title: string; kind: string; excerpt: string };

export function findPassages(docs: DocText[], query: string, limit = 8): Passage[] {
  const terms = query.toLowerCase().split(/[^a-z0-9#.'"-]+/).filter((t) => t.length > 1);
  const out: (Passage & { score: number })[] = [];
  for (const d of docs) {
    const text = d.content_text ?? "";
    const paras = text.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
    for (const p of paras) {
      const low = p.toLowerCase();
      const score = terms.reduce((n, t) => n + (low.includes(t) ? 1 : 0), 0);
      if (score) out.push({ documentId: d.id, title: d.title, kind: d.kind, excerpt: p.slice(0, 400), score });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score: _s, ...p }) => p);
}
