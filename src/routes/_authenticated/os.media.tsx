import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ImageIcon, RotateCcw, Search, Upload, Video } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { uploadMedia } from "@/lib/media-upload";
import { useOsSession } from "@/lib/os-session";
import { siteMediaDefinitions } from "@/lib/site-media-definitions";
import { OsCard, OsEmpty, OsPageHeader, OsPill, OsTabs } from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/media")({
  head: () => ({ meta: [{ title: "Website Media — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: MediaManager,
});

export type MediaRow = {
  id: string; filename: string; url: string; alt_text: string | null; mime_type: string | null;
  size_bytes: number | null; storage_path: string | null; media_kind: string; is_archived: boolean;
};

function useMediaData() {
  return useQuery({
    queryKey: ["os-media"],
    queryFn: async () => {
      const [media, placements] = await Promise.all([
        supabase.from("media").select("id, filename, url, alt_text, mime_type, size_bytes, storage_path, media_kind, is_archived").eq("is_archived", false).order("created_at", { ascending: false }),
        supabase.from("site_media_placements").select("id, placement_key, page_label, placement_label, media_id, default_url, default_alt_text, sort_order").order("page_label").order("sort_order"),
      ]);
      if (media.error) throw media.error;
      if (placements.error) throw placements.error;
      return { media: (media.data ?? []) as MediaRow[], placements: placements.data ?? [] };
    },
  });
}

function MediaManager() {
  const { data, isLoading } = useMediaData();
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const [tab, setTab] = useState("website");
  const [search, setSearch] = useState("");
  const [alt, setAlt] = useState("");
  const [status, setStatus] = useState("");
  const refresh = () => { client.invalidateQueries({ queryKey: ["os-media"] }); client.invalidateQueries({ queryKey: ["site-media-placements"] }); };

  const upload = useMutation({
    mutationFn: async (file: File) => uploadMedia(file, alt, session?.userId),
    onSuccess: () => { setStatus("Upload complete."); setAlt(""); refresh(); },
    onError: (error: Error) => setStatus(error.message),
  });
  const assign = useMutation({
    mutationFn: async ({ id, mediaId, label }: { id: string; mediaId: string | null; label: string }) => {
      const { error } = await supabase.from("site_media_placements").update({ media_id: mediaId, updated_by: session?.userId ?? null }).eq("id", id);
      if (error) throw error;
      await supabase.from("audit_events").insert({ actor_id: session?.userId ?? null, actor_name: session?.fullName ?? null, action: "WEBSITE_MEDIA_CHANGED", record_type: "site_media", record_label: label, new_value: mediaId ?? "DEFAULT" });
    },
    onSuccess: refresh,
  });
  const archive = useMutation({
    mutationFn: async (item: MediaRow) => {
      const used = (data?.placements ?? []).some((p) => p.media_id === item.id);
      if (used) throw new Error("Restore every placement using this file before deleting it.");
      const { error } = await supabase.from("media").update({ is_archived: true }).eq("id", item.id);
      if (error) throw error;
      if (item.storage_path) await supabase.storage.from("site-media").remove([item.storage_path]);
    },
    onSuccess: () => { setStatus("File deleted."); refresh(); },
    onError: (error: Error) => setStatus(error.message),
  });
  const visible = useMemo(() => (data?.media ?? []).filter((m) => m.filename.toLowerCase().includes(search.toLowerCase())), [data, search]);
  const placements = siteMediaDefinitions.map((definition) => ({
    ...definition,
    db: data?.placements.find((item) => item.placement_key === definition.key),
  }));
  const grouped = placements.reduce<Record<string, typeof placements>>((groups, placement) => {
    const page = placement.page;
    groups[page] = [...(groups[page] ?? []), placement];
    return groups;
  }, {});

  return <>
    <OsPageHeader eyebrow="Website content" title="MEDIA & GALLERY" subtitle="Upload once, then place images across the website and DPG Journal." />
    {status ? <p className="mb-4 text-sm text-accent">{status}</p> : null}
    <OsTabs tabs={[{ id: "website", label: "Website media" }, { id: "library", label: "Media library" }]} active={tab} onChange={setTab} />
    {isLoading || !data ? <OsCard><OsEmpty message="Loading media…" /></OsCard> : tab === "website" ? (
      <div className="space-y-5">
        {Object.entries(grouped).map(([page, placements]) => <OsCard key={page}>
          <h2 className="display text-2xl">{page}</h2>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {placements?.map((p) => {
              const selected = data.media.find((m) => m.id === p.db?.media_id);
              const updatePlacement = async (mediaId: string | null) => {
                const payload = { placement_key: p.key, page_label: p.page, placement_label: p.label, media_id: mediaId, default_url: p.fallback, default_alt_text: p.alt, sort_order: p.order, updated_by: session?.userId ?? null };
                const { data: saved, error } = await supabase.from("site_media_placements").upsert(payload, { onConflict: "placement_key" }).select("id").single();
                if (error) throw error;
                await assign.mutateAsync({ id: saved.id, mediaId, label: p.label });
              };
              return <div key={p.key} className="grid grid-cols-[120px_1fr] gap-4 border border-[var(--os-border)] p-3">
                <img src={selected?.url || p.fallback} alt={selected?.alt_text || p.alt} className="aspect-[4/3] h-full w-full object-cover" />
                <div className="min-w-0"><p className="text-sm text-foreground">{p.label}</p><p className="mt-1 truncate text-xs text-muted-foreground">{selected?.filename ?? "Original default"}</p>
                  <div className="mt-3 flex gap-2"><select value={p.db?.media_id ?? ""} onChange={(e) => updatePlacement(e.target.value || null)} className="min-w-0 flex-1 border border-[var(--os-border)] bg-[var(--os-surface)] px-2 py-1.5 text-xs"><option value="">Original default</option>{data.media.filter((m) => m.media_kind === "image").map((m) => <option key={m.id} value={m.id}>{m.filename}</option>)}</select>{p.db?.media_id ? <button aria-label="Restore default" title="Restore default" onClick={() => updatePlacement(null)} className="border border-[var(--os-border)] p-2 text-muted-foreground hover:text-accent"><RotateCcw className="size-4" /></button> : null}</div>
                </div>
              </div>;
            })}
          </div>
        </OsCard>)}
      </div>
    ) : <>
      <OsCard><div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end"><label className="text-xs text-muted-foreground">Description / alt text<input value={alt} onChange={(e) => setAlt(e.target.value)} className="mt-1 block h-10 w-full border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-foreground" /></label><label className="relative flex h-10 cursor-pointer items-center justify-center gap-2 border border-accent px-4 text-xs font-bold uppercase text-accent"><Upload className="size-4" />{upload.isPending ? "Uploading…" : "Upload file"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ""; }} /></label><div className="relative"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="h-10 border border-[var(--os-border)] bg-[var(--os-surface)] pl-9 pr-3 text-sm" /></div></div></OsCard>
      {visible.length === 0 ? <OsCard><OsEmpty message="No uploaded files yet." /></OsCard> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visible.map((m) => <OsCard key={m.id} className="overflow-hidden p-0">{m.media_kind === "video" ? <video src={m.url} controls preload="metadata" className="aspect-video w-full bg-background object-cover" /> : <img src={m.url} alt={m.alt_text ?? ""} className="aspect-video w-full object-cover" />}<div className="p-4"><div className="flex items-center gap-2">{m.media_kind === "video" ? <Video className="size-4 text-accent" /> : <ImageIcon className="size-4 text-accent" />}<p className="min-w-0 flex-1 truncate text-sm">{m.filename}</p><OsPill label={m.media_kind} tone="muted" /></div><p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{m.alt_text}</p><button onClick={() => archive.mutate(m)} className="mt-4 text-[10px] font-bold uppercase text-muted-foreground hover:text-accent">Delete</button></div></OsCard>)}</div>}
    </>}
  </>;
}