import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/relationships")({
  head: () => ({ meta: [{ title: "Relationships — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Relationships"
      summary="The partnerships that generate DPG's work."
      items={[
        "Tiers: strategic, active, developing, new and dormant",
        "Opportunities, projects, revenue and pipeline attributed to each partner",
        "Health view driven by transparent rules — last contact, open work, history",
      ]}
    />
  ),
});
