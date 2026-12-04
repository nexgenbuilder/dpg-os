import { createFileRoute } from "@tanstack/react-router";

import { ServiceLanding } from "@/components/service-landing";
import { servicePages } from "@/lib/service-pages";

const page = servicePages.find((item) => item.slug === "/patios-pool-decks")!;

export const Route = createFileRoute("/patios-pool-decks")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Patios & Pool Decks | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Paver, porcelain and natural stone patios and pool decks built for comfort underfoot and long-term stability across the Bay Area.",
      },
      { property: "og:title", content: "Expand Your Living Space Outdoors | DPG Patios & Pool Decks" },
      { property: "og:description", content: "Entertaining surfaces designed around how you actually host." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <ServiceLanding page={page} />,
});
