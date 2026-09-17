import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/contacts")({
  head: () => ({ meta: [{ title: "Contacts — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Contacts"
      summary="A 360° view of every person DPG works with."
      items={[
        "Header with company, role, phone, email, owner, last and next interaction",
        "Overview, activity, opportunities, projects, communications, files and notes",
        "Chronological timeline of every interaction",
      ]}
    />
  ),
});
