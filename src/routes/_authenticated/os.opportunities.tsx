import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/opportunities")({
  head: () => ({ meta: [{ title: "Opportunities — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Opportunities"
      summary="The sales pipeline from qualified through won."
      items={[
        "Kanban, table and forecast views across all eight stages",
        "Multi-scope deal value — pool, driveway, landscape and kitchen in one number",
        "Estimate, proposal, communications and visualization tabs",
        "Mark won and create the project with all details carried forward",
      ]}
    />
  ),
});
