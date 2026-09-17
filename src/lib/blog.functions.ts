import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env["SUPABASE_URL"]!,
    process.env["SUPABASE_PUBLISHABLE_KEY"]!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

export type PublicPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  featuredImage: string | null;
  socialImage: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  publishedAt: string | null;
  isFeatured: boolean;
  category: { name: string; slug: string } | null;
  author: { name: string; title: string | null } | null;
  tags: string[];
};

const POST_SELECT =
  "id, title, slug, excerpt, body, featured_image_url, social_image_url, seo_title, meta_description, canonical_url, published_at, is_featured, blog_categories(name, slug), blog_authors(name, title), blog_post_tags(blog_tags(name))";

type Row = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  featured_image_url: string | null;
  social_image_url: string | null;
  seo_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  published_at: string | null;
  is_featured: boolean | null;
  blog_categories: { name: string; slug: string } | null;
  blog_authors: { name: string; title: string | null } | null;
  blog_post_tags: { blog_tags: { name: string } | null }[] | null;
};

function shape(row: Row): PublicPost {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    body: row.body,
    featuredImage: row.featured_image_url,
    socialImage: row.social_image_url,
    seoTitle: row.seo_title,
    metaDescription: row.meta_description,
    canonicalUrl: row.canonical_url,
    publishedAt: row.published_at,
    isFeatured: Boolean(row.is_featured),
    category: row.blog_categories ?? null,
    author: row.blog_authors ?? null,
    tags: (row.blog_post_tags ?? []).map((t) => t.blog_tags?.name).filter((n): n is string => Boolean(n)),
  };
}

export const listPublishedPosts = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await publicClient()
    .from("blog_posts")
    .select(POST_SELECT)
    .eq("status", "PUBLISHED")
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  return ((data ?? []) as unknown as Row[]).map(shape);
});

export const getPostBySlug = createServerFn({ method: "GET" })
  .inputValidator((data) => z.object({ slug: z.string().min(1) }).parse(data))
  .handler(async ({ data }) => {
    const client = publicClient();
    const { data: row, error } = await client
      .from("blog_posts")
      .select(POST_SELECT)
      .eq("slug", data.slug)
      .eq("status", "PUBLISHED")
      .lte("published_at", new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    if (!row) return null;
    const post = shape(row as unknown as Row);

    const { data: related } = await client
      .from("blog_posts")
      .select(POST_SELECT)
      .eq("status", "PUBLISHED")
      .neq("slug", data.slug)
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .limit(3);

    return { post, related: ((related ?? []) as unknown as Row[]).map(shape) };
  });
