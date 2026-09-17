import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/communications")({
  head: () => ({ meta: [{ title: "Communications — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Communications"
      summary="Calls, emails, texts and internal notes on every record."
      items={[
        "Log a call or message, write an internal note, draft an email or text",
        "Chronological communication timeline on leads, contacts, projects and invoices",
        "Email and text providers are connected separately — nothing is sent until they are",
      ]}
    />
  ),
});
