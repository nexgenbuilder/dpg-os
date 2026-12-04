import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { PostBody } from "@/components/post-body";
import { MediaPicker } from "@/components/os/media-picker";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import {
  OsCard,
  OsEmpty,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  labelize,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/blog/$id")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Edit post — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: PostEditor,
});

type Draft = {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  featured_image_url: string;
  social_image_url: string;
  seo_title: string;
  meta_description: string;
  canonical_url: string;
  status: string;
  publish_at: string;
  category_id: string;
  author_id: string;
  is_featured: boolean;
};

const EMPTY: Draft = {
  title: "",
  slug: "",
  excerpt: "",
  body: "",
  featured_image_url: "",
  social_image_url: "",
  seo_title: "",
  meta_description: "",
  canonical_url: "",
  status: "DRAFT",
  publish_at: "",
  category_id: "",
  author_id: "",
  is_featured: false,
};

const STATUSES = ["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED"];

const AI_HELPERS = [
  "Outline this article",
  "Suggest three headlines",
  "Rewrite for readability",
  "Write the excerpt",
  "Write SEO title and meta description",
  "Suggest related services and internal links",
  "Write social copy",
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

const inputClass =
  "w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-accent";

function PostEditor() {
  const { id } = Route.useParams();
  const isNew = id === "new";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = useOsSession();
  const [tab, setTab] = useState("write");
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [status, setStatus] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["os-blog-post", id],
    queryFn: async () => {
      const [post, categories, authors, tags, postTags, revisions] = await Promise.all([
        isNew
          ? Promise.resolve({ data: null })
          : supabase.from("blog_posts").select("*").eq("id", id).maybeSingle(),
        supabase.from("blog_categories").select("id, name"),
        supabase.from("blog_authors").select("id, name"),
        supabase.from("blog_tags").select("id, name"),
        isNew
          ? Promise.resolve({ data: [] })
          : supabase.from("blog_post_tags").select("tag_id").eq("post_id", id),
        isNew
          ? Promise.resolve({ data: [] })
          : supabase
              .from("blog_revisions")
              .select("id, title, created_at, edited_by")
              .eq("post_id", id)
              .order("created_at", { ascending: false })
              .limit(10),
      ]);
      return {
        post: post.data,
        categories: categories.data ?? [],
        authors: authors.data ?? [],
        tags: tags.data ?? [],
        postTags: (postTags.data ?? []).map((t) => t.tag_id),
        revisions: revisions.data ?? [],
      };
    },
  });

  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  useEffect(() => {
    if (!data) return;
    setSelectedTags(data.postTags);
    if (data.post) {
      const p = data.post;
      setDraft({
        title: p.title ?? "",
        slug: p.slug ?? "",
        excerpt: p.excerpt ?? "",
        body: p.body ?? "",
        featured_image_url: p.featured_image_url ?? "",
        social_image_url: p.social_image_url ?? "",
        seo_title: p.seo_title ?? "",
        meta_description: p.meta_description ?? "",
        canonical_url: p.canonical_url ?? "",
        status: p.status ?? "DRAFT",
        publish_at: p.publish_at ? p.publish_at.slice(0, 16) : "",
        category_id: p.category_id ?? "",
        author_id: p.author_id ?? "",
        is_featured: Boolean(p.is_featured),
      });
    }
  }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const nowIso = new Date().toISOString();
      const payload = {
        title: draft.title,
        slug: draft.slug || slugify(draft.title),
        excerpt: draft.excerpt || null,
        body: draft.body,
        featured_image_url: draft.featured_image_url || null,
        social_image_url: draft.social_image_url || null,
        seo_title: draft.seo_title || null,
        meta_description: draft.meta_description || null,
        canonical_url: draft.canonical_url || null,
        status: draft.status as "DRAFT",
        publish_at: draft.publish_at ? new Date(draft.publish_at).toISOString() : null,
        published_at:
          draft.status === "PUBLISHED"
            ? (data?.post?.published_at ?? nowIso)
            : draft.status === "SCHEDULED"
              ? draft.publish_at
                ? new Date(draft.publish_at).toISOString()
                : null
              : null,
        category_id: draft.category_id || null,
        author_id: draft.author_id || null,
        is_featured: draft.is_featured,
      };

      let postId = id;
      if (isNew) {
        const { data: inserted, error } = await supabase.from("blog_posts").insert(payload).select("id").single();
        if (error) throw error;
        postId = inserted.id;
      } else {
        const { error } = await supabase.from("blog_posts").update(payload).eq("id", id);
        if (error) throw error;
      }

      await supabase.from("blog_post_tags").delete().eq("post_id", postId);
      if (selectedTags.length > 0) {
        await supabase
          .from("blog_post_tags")
          .insert(selectedTags.map((tagId) => ({ post_id: postId, tag_id: tagId })));
      }

      await supabase.from("blog_revisions").insert({
        post_id: postId,
        title: payload.title,
        body: payload.body,
        edited_by: session?.userId ?? null,
      });

      if (data?.post && data.post.status !== draft.status) {
        await supabase.from("audit_events").insert({
          actor_id: session?.userId ?? null,
          actor_name: session?.fullName ?? null,
          action: "BLOG_STATUS_CHANGED",
          record_type: "blog_post",
          record_id: postId,
          record_label: payload.title,
          previous_value: data.post.status,
          new_value: draft.status,
        });
      }

      return postId;
    },
    onSuccess: (postId) => {
      setStatus("Saved.");
      queryClient.invalidateQueries({ queryKey: ["os-blog-list"] });
      queryClient.invalidateQueries({ queryKey: ["os-blog-post", id] });
      if (isNew) navigate({ to: "/os/blog/$id", params: { id: postId } });
    },
    onError: (error: Error) => setStatus(error.message),
  });

  if (isLoading) {
    return (
      <OsCard>
        <OsEmpty message="Loading post…" />
      </OsCard>
    );
  }

  const publicUrl = `/journal/${draft.slug || slugify(draft.title)}`;

  return (
    <>
      <OsPageHeader
        eyebrow="Blog CMS"
        title={isNew ? "NEW POST" : draft.title.toUpperCase() || "UNTITLED POST"}
        subtitle={draft.status === "PUBLISHED" ? `Live at ${publicUrl}` : `Will publish at ${publicUrl}`}
        actions={
          <>
            <OsPill label={labelize(draft.status)} tone={draft.status === "PUBLISHED" ? "good" : "muted"} />
            <button
              onClick={() => save.mutate()}
              disabled={save.isPending || draft.title.trim().length === 0}
              className="rounded-sm bg-accent px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-foreground disabled:opacity-50"
            >
              {save.isPending ? "Saving…" : "Save post"}
            </button>
          </>
        }
      />

      {status ? <p className="mb-4 text-xs text-accent">{status}</p> : null}

      <OsTabs
        tabs={[
          { id: "write", label: "Write" },
          { id: "seo", label: "SEO & social" },
          { id: "preview", label: "Preview" },
          { id: "history", label: "Revisions" },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
        <div className="space-y-4">
          {tab === "write" ? (
            <OsCard className="space-y-4">
              <Field label="Title">
                <input
                  value={draft.title}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      title: e.target.value,
                      slug: d.slug || slugify(e.target.value),
                    }))
                  }
                  className={inputClass}
                  placeholder="What paver driveways really cost in the Bay Area"
                />
              </Field>
              <Field label="Slug" hint={`Public address: ${publicUrl}`}>
                <input
                  value={draft.slug}
                  onChange={(e) => setDraft((d) => ({ ...d, slug: slugify(e.target.value) }))}
                  className={inputClass}
                />
              </Field>
              <Field label="Excerpt">
                <textarea
                  value={draft.excerpt}
                  onChange={(e) => setDraft((d) => ({ ...d, excerpt: e.target.value }))}
                  rows={3}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Body"
                hint="Use ## for headings, > for quotes and - for lists. Add uploaded images or videos below."
              >
                <textarea
                  value={draft.body}
                  onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
                  rows={20}
                  className={`${inputClass} font-mono text-xs leading-6`}
                />
              </Field>
              <Field label="Add media to article">
                <MediaPicker onPick={(url, kind) => setDraft((d) => ({ ...d, body: `${d.body}${d.body ? "\n\n" : ""}${kind === "video" ? `@[video](${url})` : `![Image description](${url})`}` }))} />
              </Field>
              <Field label="Featured image link">
                <input
                  value={draft.featured_image_url}
                  onChange={(e) => setDraft((d) => ({ ...d, featured_image_url: e.target.value }))}
                  className={inputClass}
                  placeholder="https://…"
                />
              </Field>
              <MediaPicker kind="image" onPick={(url) => setDraft((d) => ({ ...d, featured_image_url: url }))} />
            </OsCard>
          ) : tab === "seo" ? (
            <OsCard className="space-y-4">
              <Field label="SEO title" hint="Leave empty to use the post title.">
                <input
                  value={draft.seo_title}
                  onChange={(e) => setDraft((d) => ({ ...d, seo_title: e.target.value }))}
                  className={inputClass}
                />
              </Field>
              <Field label="Meta description">
                <textarea
                  value={draft.meta_description}
                  onChange={(e) => setDraft((d) => ({ ...d, meta_description: e.target.value }))}
                  rows={3}
                  className={inputClass}
                />
              </Field>
              <Field label="Social share image link">
                <input
                  value={draft.social_image_url}
                  onChange={(e) => setDraft((d) => ({ ...d, social_image_url: e.target.value }))}
                  className={inputClass}
                  placeholder="https://…"
                />
              </Field>
              <MediaPicker kind="image" onPick={(url) => setDraft((d) => ({ ...d, social_image_url: url }))} />
              <Field label="Embed a YouTube or Vimeo video" hint="Only YouTube and Vimeo links are accepted.">
                <div className="flex gap-2"><input id="video-embed-url" className={inputClass} placeholder="https://youtube.com/watch?v=…" /><button type="button" onClick={() => { const input = document.getElementById("video-embed-url") as HTMLInputElement | null; if (input?.value) { setDraft((d) => ({ ...d, body: `${d.body}${d.body ? "\n\n" : ""}@[embed](${input.value})` })); input.value = ""; } }} className="border border-accent px-3 text-[10px] font-bold uppercase text-accent">Add</button></div>
              </Field>
              <Field label="Canonical URL" hint="Only needed when the article is published elsewhere first.">
                <input
                  value={draft.canonical_url}
                  onChange={(e) => setDraft((d) => ({ ...d, canonical_url: e.target.value }))}
                  className={inputClass}
                />
              </Field>
            </OsCard>
          ) : tab === "preview" ? (
            <OsCard>
              <OsSectionTitle>Preview</OsSectionTitle>
              <h1 className="display text-3xl text-foreground">{draft.title || "Untitled post"}</h1>
              {draft.excerpt ? <p className="mt-4 text-sm text-muted-foreground">{draft.excerpt}</p> : null}
              {draft.featured_image_url ? (
                <img src={draft.featured_image_url} alt="" className="mt-6 w-full object-cover" />
              ) : null}
              <div className="mt-6">
                <PostBody body={draft.body} />
              </div>
            </OsCard>
          ) : (
            <OsCard>
              <OsSectionTitle>Revision history</OsSectionTitle>
              {(data?.revisions ?? []).length === 0 ? (
                <OsEmpty message="No revisions saved yet." />
              ) : (
                <ul className="space-y-2 text-sm">
                  {(data?.revisions ?? []).map((r) => (
                    <li key={r.id} className="flex justify-between gap-3 border-b border-[var(--os-border)] pb-2">
                      <span className="text-foreground">{r.title}</span>
                      <span className="text-xs text-muted-foreground">{shortDate(r.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </OsCard>
          )}
        </div>

        <div className="space-y-4">
          <OsCard className="space-y-4">
            <Field label="Status">
              <select
                value={draft.status}
                onChange={(e) => setDraft((d) => ({ ...d, status: e.target.value }))}
                className={inputClass}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelize(s)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Publish date" hint="Used when the post is scheduled.">
              <input
                type="datetime-local"
                value={draft.publish_at}
                onChange={(e) => setDraft((d) => ({ ...d, publish_at: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Category">
              <select
                value={draft.category_id}
                onChange={(e) => setDraft((d) => ({ ...d, category_id: e.target.value }))}
                className={inputClass}
              >
                <option value="">None</option>
                {(data?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Author">
              <select
                value={draft.author_id}
                onChange={(e) => setDraft((d) => ({ ...d, author_id: e.target.value }))}
                className={inputClass}
              >
                <option value="">None</option>
                {(data?.authors ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={draft.is_featured}
                onChange={(e) => setDraft((d) => ({ ...d, is_featured: e.target.checked }))}
              />
              Feature this post
            </label>
          </OsCard>

          <OsCard>
            <OsSectionTitle>Tags</OsSectionTitle>
            <div className="flex flex-wrap gap-2">
              {(data?.tags ?? []).map((t) => {
                const on = selectedTags.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() =>
                      setSelectedTags((prev) => (on ? prev.filter((x) => x !== t.id) : [...prev, t.id]))
                    }
                    className={`rounded-sm border px-2.5 py-1 text-[10px] uppercase tracking-[0.12em] ${
                      on ? "border-accent bg-accent text-accent-foreground" : "border-[var(--os-border)] text-muted-foreground"
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </OsCard>

          <OsCard>
            <OsSectionTitle>Writing assistance</OsSectionTitle>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {AI_HELPERS.map((h) => (
                <li key={h} className="flex gap-2">
                  <span className="mt-2 h-1 w-3 shrink-0 bg-accent" />
                  {h}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Assistance is prepared for review and never publishes on its own. It becomes available once an AI
              provider is connected in Admin.
            </p>
          </OsCard>
        </div>
      </div>
    </>
  );
}
