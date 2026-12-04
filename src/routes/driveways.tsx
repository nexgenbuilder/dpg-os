import { createFileRoute } from "@tanstack/react-router";

import { ServiceLanding } from "@/components/service-landing";
import { servicePages } from "@/lib/service-pages";

const page = servicePages.find((item) => item.slug === "/driveways")!;

export const Route = createFileRoute("/driveways")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Paver & Concrete Driveways | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Custom paver and concrete driveways for Bay Area homes—engineered base, drainage and architectural detailing by one design-build team.",
      },
      { property: "og:title", content: "Durable. Beautiful. Built to Last. | DPG Driveways" },
      { property: "og:description", content: "Bay Area paver and concrete driveways designed and built by DPG Outdoor Living." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <ServiceLanding page={page} />,
});
