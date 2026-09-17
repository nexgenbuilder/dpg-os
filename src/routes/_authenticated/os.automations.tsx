import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/automations")({
  head: () => ({ meta: [{ title: "Automations — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Automations"
      summary="When this happens, do that — with a full run history."
      items={[
        "Builder: when, if, wait, then",
        "Route new website leads, chase open proposals, flag low stock, prompt project creation",
        "Active, paused and draft states with every execution logged",
      ]}
    />
  ),
});
