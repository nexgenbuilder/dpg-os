import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Search, Upload, Video } from "lucide-react";
import { useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { uploadMedia } from "@/lib/media-upload";
import { useOsSession } from "@/lib/os-session";
import { OsButton } from "./os-form";

export function MediaPicker({
  onPick,
  kind = "all",
}: {
  onPick: (url: string, mediaKind: string) => void;
  kind?: "image" | "video" | "all";
}) {
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const [alt, setAlt] = useState("");
  const [search, setSearch] = useState("");
  const {
    data = [],
    error,
    refetch,
  } = useQuery({
    queryKey: ["os-media-picker"],
    queryFn: async () => {
      const { data, error: queryError } = await supabase
        .from("media")
        .select("id, filename, url, alt_text, media_kind, created_at")
        .eq("is_archived", false)
        .order("created_at", { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });
  const upload = useMutation({
    mutationFn: (file: File) => uploadMedia(file, alt, session?.userId),
    onSuccess: (item) => {
      onPick(item.url, item.kind);
      void client.invalidateQueries({ queryKey: ["os-media-picker"] });
      void client.invalidateQueries({ queryKey: ["os-media"] });
    },
  });
  const visible = useMemo(
    () =>
      data.filter(
        (item) =>
          (kind === "all" || item.media_kind === kind) &&
          (!search.trim() ||
            [item.filename, item.alt_text].some((value) =>
              value?.toLowerCase().includes(search.toLowerCase()),
            )),
      ),
    [data, kind, search],
  );

  return (
    <div className="rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <input
          value={alt}
          onChange={(event) => setAlt(event.target.value)}
          placeholder="Description or video title"
          className="h-10 min-w-0 rounded-lg border border-[var(--os-border)] bg-background px-3 text-sm"
        />
        <div className="relative">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <input
            aria-label="Search media"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search library"
            className="h-10 w-full rounded-lg border border-[var(--os-border)] bg-background pl-9 pr-3 text-sm"
          />
        </div>
        <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-accent px-3 text-xs font-bold uppercase text-accent">
          <Upload className="size-4" />
          Upload
          <input
            type="file"
            accept={
              kind === "image"
                ? "image/jpeg,image/png,image/webp,image/avif"
                : kind === "video"
                  ? "video/mp4,video/webm"
                  : "image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
            }
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload.mutate(file);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {error ? (
        <div className="mt-3">
          <p className="text-sm text-destructive">{error.message}</p>
          <OsButton variant="ghost" onClick={() => void refetch()}>
            Try again
          </OsButton>
        </div>
      ) : null}
      <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
        {visible.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onPick(item.url, item.media_kind)}
            className="w-32 shrink-0 overflow-hidden rounded-lg border border-[var(--os-border)] text-left hover:border-accent"
          >
            {item.media_kind === "video" ? (
              <div className="grid aspect-video place-items-center bg-background">
                <Video className="size-5 text-accent" />
              </div>
            ) : (
              <img
                src={item.url}
                alt={item.alt_text ?? ""}
                className="aspect-video w-full object-cover"
              />
            )}
            <span className="flex items-center gap-1 truncate p-2 text-[10px] text-muted-foreground">
              <ImageIcon className="size-3" />
              {item.filename}
            </span>
          </button>
        ))}
      </div>
      {!error && visible.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">No matching assets.</p>
      ) : null}
      {upload.error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {upload.error.message}
        </p>
      ) : null}
    </div>
  );
}
