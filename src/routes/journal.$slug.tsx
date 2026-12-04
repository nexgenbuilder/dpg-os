import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { PostBody } from "@/components/post-body";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { getPostBySlug } from "@/lib/blog.functions";

export const Route = createFileRoute("/journal/$slug")({
  staticData: { sitemap: true },
  loader: async ({ params }) => {
    const result = await getPostBySlug({ data: { slug: params.slug } });
    if (!result) throw notFound();
    return result;
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return { meta: [{ title: "Article unavailable | DPG Outdoor Living" }, { name: "robots", content: "noindex" }] };
    }
    const { post } = loaderData;
    const title = post.seoTitle ?? `${post.title} | DPG Outdoor Living`;
    const description = post.metaDescription ?? post.excerpt ?? "Notes from the DPG Outdoor Living build team.";
    const image = post.socialImage ?? post.featuredImage;
    const absolute = image && /^https?:\/\//.test(image) ? image : null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(absolute
          ? [
              { property: "og:image", content: absolute },
              { name: "twitter:image", content: absolute },
            ]
          : []),
      ],
      links: post.canonicalUrl ? [{ rel: "canonical", href: post.canonicalUrl }] : [],
    };
  },
  errorComponent: () => (
    <SiteShell>
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-36 text-center">
        <h1 className="display text-4xl">ARTICLE UNAVAILABLE</h1>
        <p className="mt-4 text-sm text-muted-foreground">Please try again in a moment.</p>
      </div>
    </SiteShell>
  ),
  notFoundComponent: () => (
    <SiteShell>
      <div className="mx-auto max-w-3xl px-5 pb-24 pt-36 text-center">
        <h1 className="display text-4xl">ARTICLE NOT FOUND</h1>
        <p className="mt-4 text-sm text-muted-foreground">This article may have been moved or unpublished.</p>
        <Button asChild className="mt-8 h-12 rounded-none bg-accent text-accent-foreground">
          <Link to="/journal">Back to DPG Journal</Link>
        </Button>
      </div>
    </SiteShell>
  ),
  component: ArticlePage,
});

function ArticlePage() {
  const { post, related } = Route.useLoaderData();
  const published = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : "";

  return (
    <SiteShell>
      <article className="mx-auto max-w-[900px] px-5 pb-24 pt-32 sm:px-8">
        <Link to="/journal" className="eyebrow text-accent">
          ← DPG Journal
        </Link>
        <p className="eyebrow mt-8">{post.category?.name ?? "Outdoor living"}</p>
        <h1 className="display mt-3 text-[clamp(2.25rem,5vw,4.25rem)] leading-[.9]">{post.title}</h1>
        <p className="mt-6 text-xs uppercase tracking-[0.16em] text-muted-foreground">
          {published}
          {post.author ? ` · ${post.author.name}${post.author.title ? `, ${post.author.title}` : ""}` : ""}
        </p>

        {post.featuredImage ? (
          <img
            src={post.featuredImage}
            alt={post.title}
            className="mt-10 aspect-[16/9] w-full border border-border object-cover"
          />
        ) : null}

        {post.excerpt ? (
          <p className="mt-10 border-l-2 border-accent pl-5 text-lg leading-8 text-foreground">{post.excerpt}</p>
        ) : null}

        <div className="mt-10">
          <PostBody body={post.body} />
        </div>

        {post.tags.length > 0 ? (
          <div className="mt-12 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <span key={tag} className="border border-border px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                {tag}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-16 border-t border-border pt-10">
          <h2 className="display text-3xl">PLANNING SOMETHING LIKE THIS?</h2>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground">
            Tell us about your property and we will walk you through design, budget and build.
          </p>
          <Button asChild className="mt-6 h-12 rounded-none bg-accent px-6 text-xs font-bold uppercase text-accent-foreground">
            <Link to="/contact">
              Start your project <ArrowRight />
            </Link>
          </Button>
        </div>

        {related.length > 0 ? (
          <div className="mt-16 border-t border-border pt-10">
            <p className="eyebrow">Keep reading</p>
            <div className="mt-6 grid gap-6 sm:grid-cols-3">
              {related.map((item) => (
                <Link key={item.id} to="/journal/$slug" params={{ slug: item.slug }} className="group">
                  <p className="display text-lg leading-tight group-hover:text-accent">{item.title}</p>
                  <p className="mt-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">
                    {item.category?.name ?? "Outdoor living"}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </article>
    </SiteShell>
  );
}
