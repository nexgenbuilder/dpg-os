import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsMetric,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  labelize,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/blog/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Blog CMS — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: BlogDashboard,
});

function useBlogData() {
  return useQuery({
    queryKey: ["os-blog-list"],
    queryFn: async () => {
      const [posts, categories, tags, authors, media] = await Promise.all([
        supabase
          .from("blog_posts")
          .select("id, title, slug, status, publish_at, published_at, updated_at, category_id, author_id, is_featured")
          .order("updated_at", { ascending: false }),
        supabase.from("blog_categories").select("id, name, slug"),
        supabase.from("blog_tags").select("id, name"),
        supabase.from("blog_authors").select("id, name, title"),
        supabase.from("media").select("id, filename, url, alt_text").limit(24),
      ]);
      return {
        posts: posts.data ?? [],
        categories: categories.data ?? [],
        tags: tags.data ?? [],
        authors: authors.data ?? [],
        media: media.data ?? [],
      };
    },
  });
}

const STATUS_TONE: Record<string, "muted" | "accent" | "good" | "warn"> = {
  PUBLISHED: "good",
  SCHEDULED: "accent",
  IN_REVIEW: "accent",
  DRAFT: "muted",
  ARCHIVED: "warn",
};

function BlogDashboard() {
  const { data, isLoading } = useBlogData();
  const [filter, setFilter] = useState("ALL");

  const posts = data?.posts ?? [];
  const counts = (status: string) => posts.filter((p) => p.status === status).length;
  const visible = filter === "ALL" ? posts : posts.filter((p) => p.status === filter);

  return (
    <>
      <OsPageHeader
        eyebrow="Content"
        title="BLOG CMS"
        subtitle="Publishes straight to DPG Journal. Only published posts appear publicly."
        actions={
          <Link
            to="/os/blog/$id"
            params={{ id: "new" }}
            className="rounded-sm bg-accent px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-foreground"
          >
            New post
          </Link>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <OsMetric label="Total posts" value={String(posts.length)} />
        <OsMetric label="Published" value={String(counts("PUBLISHED"))} accent />
        <OsMetric label="Drafts" value={String(counts("DRAFT"))} />
        <OsMetric label="Scheduled" value={String(counts("SCHEDULED"))} />
        <OsMetric label="Authors" value={String(data?.authors.length ?? 0)} />
      </div>

      <OsFilterBar
        options={[
          { id: "ALL", label: "All", count: posts.length },
          { id: "DRAFT", label: "Draft", count: counts("DRAFT") },
          { id: "IN_REVIEW", label: "In review", count: counts("IN_REVIEW") },
          { id: "SCHEDULED", label: "Scheduled", count: counts("SCHEDULED") },
          { id: "PUBLISHED", label: "Published", count: counts("PUBLISHED") },
          { id: "ARCHIVED", label: "Archived", count: counts("ARCHIVED") },
        ]}
        active={filter}
        onChange={setFilter}
      />

      <OsCard className="p-0">
        {isLoading ? (
          <OsEmpty message="Loading posts…" />
        ) : visible.length === 0 ? (
          <OsEmpty message="No posts in this view." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-5 py-3">Title</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Author</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((post) => (
                  <tr key={post.id} className="border-t border-[var(--os-border)] hover:bg-[var(--os-surface)]">
                    <td className="px-5 py-3">
                      <Link to="/os/blog/$id" params={{ id: post.id }} className="text-foreground hover:text-accent">
                        {post.title}
                      </Link>
                      <span className="block text-xs text-muted-foreground">/journal/{post.slug}</span>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {data?.categories.find((c) => c.id === post.category_id)?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {data?.authors.find((a) => a.id === post.author_id)?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3">
                      <OsPill label={labelize(post.status)} tone={STATUS_TONE[post.status] ?? "muted"} />
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {shortDate(post.published_at ?? post.publish_at ?? post.updated_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </OsCard>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <OsCard>
          <OsSectionTitle>Categories</OsSectionTitle>
          <ul className="space-y-1.5 text-sm text-foreground">
            {(data?.categories ?? []).map((c) => (
              <li key={c.id} className="flex justify-between gap-3">
                {c.name}
                <span className="text-xs text-muted-foreground">
                  {posts.filter((p) => p.category_id === c.id).length}
                </span>
              </li>
            ))}
          </ul>
        </OsCard>
        <OsCard>
          <OsSectionTitle>Tags</OsSectionTitle>
          <div className="flex flex-wrap gap-2">
            {(data?.tags ?? []).map((t) => (
              <span key={t.id} className="border border-[var(--os-border)] px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                {t.name}
              </span>
            ))}
          </div>
        </OsCard>
        <OsCard>
          <OsSectionTitle>Authors</OsSectionTitle>
          <ul className="space-y-2 text-sm">
            {(data?.authors ?? []).map((a) => (
              <li key={a.id}>
                <p className="text-foreground">{a.name}</p>
                <p className="text-xs text-muted-foreground">{a.title ?? "Author"}</p>
              </li>
            ))}
          </ul>
        </OsCard>
      </div>
    </>
  );
}
