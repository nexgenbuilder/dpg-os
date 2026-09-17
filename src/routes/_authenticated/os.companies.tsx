import { createFileRoute } from "@tanstack/react-router";
import { ModulePlaceholder } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/companies")({
  head: () => ({ meta: [{ title: "Companies — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: () => (
    <ModulePlaceholder
      title="Companies"
      summary="Builders, architects, designers, suppliers and partners."
      items={[
        "Company profile with revenue generated, won work and current pipeline",
        "People, relationships, opportunities, projects, activity, files and notes",
        "Partner attribution that follows the work through to profitability",
      ]}
    />
  ),
});
