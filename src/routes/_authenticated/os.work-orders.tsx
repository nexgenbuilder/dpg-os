import { createFileRoute } from "@tanstack/react-router";
import { FieldWorkspace } from "@/components/os/field-workspace";
export const Route = createFileRoute("/_authenticated/os/work-orders")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Work Orders & Material Lists — DPG OS" },
      {
        name: "description",
        content:
          "Manage sold-job work orders, material lists, client walkthrough sign-off, and vendor handoff.",
      },
      { property: "og:title", content: "Work Orders & Material Lists — DPG OS" },
      {
        property: "og:description",
        content: "Work orders and material lists for DPG Outdoor Living projects.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <FieldWorkspace />,
});
