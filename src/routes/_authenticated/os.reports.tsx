import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/reports")({
  head: () => ({ meta: [{ title: "Reports — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Reports"
      summary="Where the business comes from and what it earns."
      items={[
        "Sales: pipeline, conversion, lead sources, revenue by rep, deal size, sales cycle",
        "Relationships: revenue, opportunities and projects generated per partner",
        "Projects, inventory and financial dashboards with date filters and export",
      ]}
    />
  ),
});
