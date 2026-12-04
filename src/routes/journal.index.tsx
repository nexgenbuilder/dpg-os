import { Link, createFileRoute } from "@tanstack/react-router";

import { SiteShell } from "@/components/site-shell";
import { listPublishedPosts } from "@/lib/blog.functions";

export const Route = createFileRoute("/journal/")({
  staticData: { sitemap: true },
  loader: () => listPublishedPosts(),
  head: () => ({
    meta: [
      { title: "DPG Journal | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Cost guides, material comparisons and build notes from a Bay Area design-build contractor with three decades of outdoor living projects.",
      },
      { property: "og:title", content: "DPG Journal | DPG Outdoor Living" },
      {
        property: "og:description",
        content: "Cost guides, material comparisons and build notes from the DPG Outdoor Living team.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: () => (
    <SiteShell>
      <JournalFrame>
        <p className="text-sm text-muted-foreground">DPG Journal is unavailable right now. Please try again shortly.</p>
      </JournalFrame>
    </SiteShell>
  ),
  notFoundComponent: () => (
    <SiteShell>
      <JournalFrame>
        <p className="text-sm text-muted-foreground">Nothing published yet.</p>
      </JournalFrame>
    </SiteShell>
  ),
  component: JournalIndex,
});

function JournalFrame({ children }: { children: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-[1500px] px-5 pb-24 pt-32 sm:px-8 lg:px-10">
      <p className="eyebrow">DPG Journal</p>
      <h1 className="display mt-3 max-w-4xl text-[clamp(2.5rem,6vw,5.5rem)] leading-[.86]">
        NOTES FROM
        <br />
        THE <span className="text-accent">BUILD SITE.</span>
      </h1>
      <p className="mt-6 max-w-xl text-sm leading-7 text-muted-foreground">
        Cost guides, material comparisons and lessons from projects across the Bay Area.
      </p>
      <div className="mt-14">{children}</div>
    </section>
  );
}

function dateLabel(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function JournalIndex() {
  const posts = Route.useLoaderData();

  return (
    <SiteShell>
      <JournalFrame>
        {posts.length === 0 ? (
          <p className="text-sm text-muted-foreground">New articles are on the way.</p>
        ) : (
          <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <Link
                key={post.id}
                to="/journal/$slug"
                params={{ slug: post.slug }}
                data-motion
                data-motion-item
                className="kinetic-card group flex flex-col bg-background p-7 transition-colors hover:bg-secondary"
              >
                {post.featuredImage ? (
                  <img
                    src={post.featuredImage}
                    alt={post.title}
                    loading="lazy"
                    className="mb-6 aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                ) : null}
                <p className="eyebrow">{post.category?.name ?? "Outdoor living"}</p>
                <h2 className="display mt-3 text-2xl leading-tight">{post.title}</h2>
                {post.excerpt ? (
                  <p className="mt-4 flex-1 text-sm leading-7 text-muted-foreground">{post.excerpt}</p>
                ) : null}
                <p className="mt-6 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                  {dateLabel(post.publishedAt)}
                  {post.author ? ` · ${post.author.name}` : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </JournalFrame>
    </SiteShell>
  );
}
