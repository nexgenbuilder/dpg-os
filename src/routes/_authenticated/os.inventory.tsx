import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/inventory")({
  head: () => ({ meta: [{ title: "Inventory — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Inventory & Materials"
      summary="What we have, what's committed and what's short."
      items={[
        "Material calculator — enter 2,400 sq ft of driveway, get every material and quantity",
        "Required, available, allocated and shortage on every project",
        "Auditable movement ledger: purchase, receive, allocate, release, consume, adjust",
        "Reorder thresholds and shortage alerts",
      ]}
    />
  ),
});
