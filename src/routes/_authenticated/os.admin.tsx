import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/admin")({
  head: () => ({ meta: [{ title: "Admin — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Admin & Settings"
      summary="People, permissions, configuration and history."
      items={[
        "Users and roles — invite, activate, deactivate, reassign",
        "Configurable lead statuses, sources, pipeline stages, categories and task types",
        "Automations, blog, assistant, notification and company settings",
        "Integration status — nothing shows as connected until it is",
        "Audit log of every meaningful change",
      ]}
    />
  ),
});
