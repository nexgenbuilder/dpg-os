export type MediaReference = { type: "Website" | "Blog" | "Proposal branding"; label: string };

export function findMediaReferences(
  url: string,
  placements: { media_id: string | null; placement_label: string; selectedUrl?: string }[],
  posts: {
    title: string;
    featured_image_url: string | null;
    social_image_url: string | null;
    body: string;
  }[],
  brandingSnapshots: { estimateLabel: string; logoUrl: unknown }[],
): MediaReference[] {
  const references: MediaReference[] = [];
  for (const placement of placements) {
    if (placement.selectedUrl === url)
      references.push({ type: "Website", label: placement.placement_label });
  }
  for (const post of posts) {
    if (post.featured_image_url === url)
      references.push({ type: "Blog", label: `${post.title} · featured image` });
    if (post.social_image_url === url)
      references.push({ type: "Blog", label: `${post.title} · social image` });
    if (post.body.includes(url))
      references.push({ type: "Blog", label: `${post.title} · article body` });
  }
  for (const snapshot of brandingSnapshots) {
    if (snapshot.logoUrl === url)
      references.push({ type: "Proposal branding", label: snapshot.estimateLabel });
  }
  return references;
}
