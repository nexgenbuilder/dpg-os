import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpenCheck, Search } from "lucide-react";
import { SOP_GUIDES, type SopGuide } from "@/content/sops";
import { OsCard, OsEmpty, OsPageHeader, OsPill } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/sops/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Portal SOPs — DPG OS" },
      {
        name: "description",
        content: "Step-by-step operating procedures and screenshots for every feature in DPG OS.",
      },
      { property: "og:title", content: "Portal SOPs — DPG OS" },
      {
        property: "og:description",
        content: "Step-by-step operating procedures and screenshots for every feature in DPG OS.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SopsIndexPage,
});

const CATEGORIES: Array<"All" | SopGuide["category"]> = [
  "All",
  "Getting Started",
  "Sales & Bidding",
  "Projects & Field",
  "Money & People",
  "Admin",
];

function SopsIndexPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | SopGuide["category"]>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SOP_GUIDES.filter((g) => {
      if (category !== "All" && g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.purpose.toLowerCase().includes(q) ||
        g.audience.toLowerCase().includes(q) ||
        g.steps.some((s) => s.title.toLowerCase().includes(q) || s.detail.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  return (
    <>
      <OsPageHeader
        eyebrow="Standard Operating Procedures"
        title="Portal SOPs"
        subtitle="Step-by-step guidelines, rules, and screenshots for every feature in the DPG portal."
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search SOPs, steps, or rules…"
            className="w-full rounded-lg border border-[var(--os-border)] bg-background py-2 pl-9 pr-3 text-sm text-foreground"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                category === cat
                  ? "bg-accent text-accent-foreground"
                  : "border border-[var(--os-border)] text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <OsCard>
          <OsEmpty message="No SOP guides match your search." />
        </OsCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((guide) => (
            <Link
              key={guide.slug}
              to="/os/sops/$slug"
              params={{ slug: guide.slug }}
              className="group flex flex-col overflow-hidden rounded-xl border border-[var(--os-border)] bg-[var(--os-surface)] transition hover:border-accent"
            >
              {guide.screenshot && (
                <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--os-border)] bg-muted">
                  <img
                    src={guide.screenshot}
                    alt={`${guide.title} screen`}
                    className="h-full w-full object-cover object-top transition duration-300 group-hover:scale-[1.02]"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <OsPill label={guide.category} tone="muted" />
                  <span className="text-[11px] text-muted-foreground">
                    {guide.steps.length} steps
                  </span>
                </div>
                <h2 className="text-base font-semibold text-foreground group-hover:text-accent">
                  {guide.title}
                </h2>
                <p className="mt-1.5 flex-1 text-xs text-muted-foreground">{guide.purpose}</p>
                <div className="mt-4 flex items-center justify-between text-xs font-medium text-accent">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpenCheck className="h-3.5 w-3.5" /> Read SOP
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
