import { createFileRoute } from "@tanstack/react-router";

import { ServiceLanding } from "@/components/service-landing";
import { servicePages } from "@/lib/service-pages";

const page = servicePages.find((item) => item.slug === "/pergolas")!;

export const Route = createFileRoute("/pergolas")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Pergolas & Outdoor Structures | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Custom pergolas, cabanas and shade structures engineered and built to give Bay Area yards architecture and year-round usability.",
      },
      { property: "og:title", content: "Shade. Style. Function. | DPG Pergolas & Structures" },
      { property: "og:description", content: "Engineered pergolas, cabanas and shade structures for Bay Area properties." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <ServiceLanding page={page} />,
});
