import { createFileRoute } from "@tanstack/react-router";

import { ServiceLanding } from "@/components/service-landing";
import { servicePages } from "@/lib/service-pages";

const page = servicePages.find((item) => item.slug === "/pools")!;

export const Route = createFileRoute("/pools")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Custom Pools & Spas | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Custom Bay Area pools, spas and water features designed with the surrounding deck, landscape and lighting as one environment.",
      },
      { property: "og:title", content: "Custom Pools Built for Your Lifestyle | DPG Outdoor Living" },
      { property: "og:description", content: "Engineered custom pools and spas designed and built by DPG Outdoor Living." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <ServiceLanding page={page} />,
});
