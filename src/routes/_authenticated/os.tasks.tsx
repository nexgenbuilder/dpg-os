import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/tasks")({
  head: () => ({ meta: [{ title: "Tasks — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Tasks"
      summary="One task system attached to every record."
      items={[
        "Calls, emails, meetings, site visits, estimates, proposals, materials and finance",
        "My Tasks, Today, Upcoming, Overdue, Completed and Team views",
        "Every task links back to the lead, project, invoice or partner it belongs to",
      ]}
    />
  ),
});
