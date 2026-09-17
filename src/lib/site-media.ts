import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

export type SiteMediaPlacement = {
  placement_key: string;
  default_url: string;
  default_alt_text: string;
  media: { id: string; url: string; alt_text: string | null; mime_type: string | null } | null;
};

export function useSiteMediaPlacements() {
  return useQuery({
    queryKey: ["site-media-placements"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_media_placements")
        .select("placement_key, default_url, default_alt_text, media:media_id(id, url, alt_text, mime_type)");
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((item) => [item.placement_key, item])) as Record<string, SiteMediaPlacement>;
    },
  });
}

export function managedMediaUrl(
  placements: Record<string, SiteMediaPlacement> | undefined,
  key: string,
  fallback: string,
) {
  return placements?.[key]?.media?.url || fallback;
}

export function managedMediaAlt(
  placements: Record<string, SiteMediaPlacement> | undefined,
  key: string,
  fallback: string,
) {
  return placements?.[key]?.media?.alt_text || placements?.[key]?.default_alt_text || fallback;
}