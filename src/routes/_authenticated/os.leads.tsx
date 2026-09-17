import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/leads")({
  head: () => ({ meta: [{ title: "Leads — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Leads"
      summary="Every inbound inquiry, routed to the right rep."
      items={[
        "Table, kanban and saved views: My Leads, Unassigned, New, Follow-up due",
        "Full lead record with scopes, budget, original inquiry and summary",
        "Assignment rules — website round robin, service, geography, partner, high value",
        "Convert to opportunity without re-entering anything",
      ]}
    />
  ),
});
