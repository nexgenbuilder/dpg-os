import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/financials")({
  head: () => ({ meta: [{ title: "Financials — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Financials"
      summary="Operational money: contracted, invoiced, collected, outstanding and margin."
      items={[
        "Contracted revenue, invoiced, collected, outstanding, projected gross profit",
        "Project costs by materials, labor, subcontractors, equipment, permits and other",
        "Invoices with milestone billing and payment records that update balances",
        "Expenses with vendor, category, receipt and project attribution",
      ]}
    />
  ),
});
