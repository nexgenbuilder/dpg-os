import type { ComponentProps } from "react";

import { managedMediaAlt, managedMediaUrl, useSiteMediaPlacements } from "@/lib/site-media";

export function ManagedImage({ placementKey, fallback, fallbackAlt, ...props }: ComponentProps<"img"> & { placementKey: string; fallback: string; fallbackAlt: string }) {
  const { data } = useSiteMediaPlacements();
  return <img {...props} suppressHydrationWarning src={managedMediaUrl(data, placementKey, fallback)} alt={managedMediaAlt(data, placementKey, fallbackAlt)} />;
}