import { createFileRoute } from "@tanstack/react-router";

import { ServiceLanding } from "@/components/service-landing";
import { servicePages } from "@/lib/service-pages";

const page = servicePages.find((item) => item.slug === "/landscape-design")!;

export const Route = createFileRoute("/landscape-design")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Landscape Design & Build | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Bay Area landscape design and construction—planting, grading, lighting and hardscape composed as one intentional environment.",
      },
      { property: "og:title", content: "Inspired Spaces for Every Property | DPG Landscape Design" },
      { property: "og:description", content: "Landscape design and construction under one roof across the San Francisco Bay Area." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <ServiceLanding page={page} />,
});
