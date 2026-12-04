import { createFileRoute } from "@tanstack/react-router";

import { ServiceLanding } from "@/components/service-landing";
import { servicePages } from "@/lib/service-pages";

const page = servicePages.find((item) => item.slug === "/outdoor-kitchens")!;

export const Route = createFileRoute("/outdoor-kitchens")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Outdoor Kitchens | DPG Outdoor Living" },
      {
        name: "description",
        content:
          "Full outdoor kitchens with weather-rated cabinetry, stone counters and layouts planned around how you host—designed and built in the Bay Area.",
      },
      { property: "og:title", content: "Cook. Entertain. Create Memories. | DPG Outdoor Kitchens" },
      { property: "og:description", content: "Weather-rated outdoor kitchens built for real cooking and hosting." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <ServiceLanding page={page} />,
});
