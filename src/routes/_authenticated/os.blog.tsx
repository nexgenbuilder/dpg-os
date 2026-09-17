import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/blog")({
  head: () => ({ meta: [{ title: "Blog CMS — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Blog CMS"
      summary="Write and publish to the DPG Outdoor Living website from here."
      items={[
        "Posts, categories, tags, media and authors",
        "Rich editor with images, quotes, callouts, embeds, preview and revision history",
        "Draft, in review, scheduled, published and archived",
        "Only published posts appear on the public website",
      ]}
    />
  ),
});
