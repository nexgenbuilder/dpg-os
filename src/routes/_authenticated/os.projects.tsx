import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/projects")({
  head: () => ({ meta: [{ title: "Projects — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Projects"
      summary="Everything sold, built and delivered."
      items={[
        "Created from won opportunities with scope, value and attribution intact",
        "Overview, scope, plans and files, materials, financials, tasks, timeline, client",
        "Structured per-trade scope that inventory, estimating and reporting all read",
        "Progress, collected, outstanding, projected margin and next milestone",
      ]}
    />
  ),
});
