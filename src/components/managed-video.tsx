import { useEffect, useRef } from "react";
import type { ComponentProps } from "react";

import { managedMediaUrl, useSiteMediaPlacements } from "@/lib/site-media";

export function ManagedVideo({
  placementKey,
  fallback,
  poster,
  ...props
}: ComponentProps<"video"> & { placementKey: string; fallback: string; poster?: string }) {
  const { data } = useSiteMediaPlacements();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      ref.current?.pause();
    }
  }, []);
  return (
    <video
      ref={ref}
      suppressHydrationWarning
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      poster={poster}
      src={managedMediaUrl(data, placementKey, fallback)}
      {...props}
    />
  );
}
