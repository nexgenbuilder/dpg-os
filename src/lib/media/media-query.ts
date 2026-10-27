/**
 * Plain-language media search, e.g. "client-shareable before videos of the pool last month".
 * Pure and deterministic: words that name a type, visibility, category or time
 * become filters; everything else stays a keyword (with simple synonyms).
 */

export type ParsedMediaQuery = {
  words: string[][]; // each entry: alternatives (synonyms); all entries must match
  kind: "image" | "video" | null;
  visibility: "private" | "client" | "public" | null;
  category: string | null;
  since: string | null; // ISO date (inclusive)
  chips: string[]; // human labels for what was understood
};

const STOP = new Set(["the", "a", "an", "of", "for", "from", "in", "on", "at", "with", "and", "show", "me", "find", "all", "any", "some", "my", "our", "that", "are", "is", "to", "taken", "uploaded"]);

const KIND: Record<string, "image" | "video"> = {
  photo: "image", photos: "image", picture: "image", pictures: "image", pics: "image", image: "image", images: "image",
  video: "video", videos: "video", clip: "video", clips: "video", footage: "video",
};

const PHRASES: [RegExp, Partial<ParsedMediaQuery> & { chip: string }][] = [
  [/\bclient[- ]?(shareable|safe)\b/, { visibility: "client", chip: "Client-shareable" }],
  [/\b(internal|private|team[- ]only)\b/, { visibility: "private", chip: "Internal" }],
  [/\b(website|public)\b/, { visibility: "public", chip: "Website" }],
  [/\bbefore\b/, { category: "before", chip: "Before" }],
  [/\b(progress|in[- ]progress|during construction)\b/, { category: "progress", chip: "Progress" }],
  [/\b(completed|finished|after|final)\b/, { category: "completed", chip: "Completed" }],
  [/\b(issues?|problems?|damage|defects?)\b/, { category: "issue", chip: "Issue" }],
  [/\b(renderings?|renders?)\b/, { category: "rendering", chip: "Rendering" }],
  [/\binspiration\b/, { category: "inspiration", chip: "Inspiration" }],
  [/\bmarketing\b/, { category: "marketing", chip: "Marketing" }],
];

const SYN: Record<string, string[]> = {
  pool: ["pool", "spa"], spa: ["spa", "pool", "hot tub"],
  pavers: ["paver", "pavers", "hardscape"], paver: ["paver", "pavers", "hardscape"],
  turf: ["turf", "synthetic", "artificial grass", "lawn"], lawn: ["lawn", "turf", "grass"],
  kitchen: ["kitchen", "grill", "bbq"], fire: ["fire", "firepit", "fireplace", "fire pit"],
  pergola: ["pergola", "patio cover", "shade"], deck: ["deck", "decking"],
};

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

function sinceFor(q: string, now: Date): [string, string] | null {
  const start = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const today = start(now);
  if (/\btoday\b/.test(q)) return [iso(today), "Today"];
  if (/\byesterday\b/.test(q)) return [iso(new Date(today.getTime() - DAY)), "Since yesterday"];
  if (/\b(this|past|last) week\b/.test(q)) return [iso(new Date(today.getTime() - 7 * DAY)), "Last 7 days"];
  if (/\b(this|past|last) month\b/.test(q)) return [iso(new Date(today.getTime() - 30 * DAY)), "Last 30 days"];
  if (/\b(this|past|last) year\b/.test(q)) return [iso(new Date(today.getTime() - 365 * DAY)), "Last 12 months"];
  const m = q.match(/\b(?:last|past) (\d{1,3}) days?\b/);
  if (m) return [iso(new Date(today.getTime() - Number(m[1]) * DAY)), `Last ${m[1]} days`];
  return null;
}

const DATE_WORDS = /\b(today|yesterday|(this|past|last) (week|month|year)|(last|past) \d{1,3} days?)\b/g;

export function parseMediaQuery(input: string, now = new Date()): ParsedMediaQuery {
  let q = input.toLowerCase().trim();
  const out: ParsedMediaQuery = { words: [], kind: null, visibility: null, category: null, since: null, chips: [] };
  const date = sinceFor(q, now);
  if (date) { out.since = date[0]; out.chips.push(date[1]); q = q.replace(DATE_WORDS, " "); }
  for (const [re, f] of PHRASES) {
    if (!re.test(q)) continue;
    if (f.visibility && !out.visibility) { out.visibility = f.visibility; out.chips.push(f.chip); }
    else if (f.category && !out.category) { out.category = f.category; out.chips.push(f.chip); }
    else continue;
    q = q.replace(re, " ");
  }
  for (const w of q.split(/[^a-z0-9-]+/).filter(Boolean)) {
    if (KIND[w]) { if (!out.kind) { out.kind = KIND[w]; out.chips.push(KIND[w] === "video" ? "Videos" : "Photos"); } continue; }
    if (STOP.has(w)) continue;
    out.words.push(SYN[w] ?? [w]);
  }
  return out;
}

export type SearchableMedia = {
  filename: string; alt_text: string | null; description?: string | null; tags: string[];
  media_kind: string; visibility: string; category: string | null; created_at: string;
};

export function matchesParsedQuery(item: SearchableMedia, p: ParsedMediaQuery): boolean {
  if (p.kind && item.media_kind !== p.kind) return false;
  if (p.visibility && item.visibility !== p.visibility) return false;
  if (p.category && item.category !== p.category && !item.tags.includes(p.category)) return false;
  if (p.since && item.created_at.slice(0, 10) < p.since) return false;
  const hay = [item.filename, item.alt_text ?? "", item.description ?? "", ...item.tags].join(" ").toLowerCase();
  return p.words.every((alts) => alts.some((a) => hay.includes(a)));
}
