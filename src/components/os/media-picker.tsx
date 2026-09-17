import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Upload, Video } from "lucide-react";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { uploadMedia } from "@/lib/media-upload";
import { useOsSession } from "@/lib/os-session";

export function MediaPicker({ onPick, kind = "all" }: { onPick: (url: string, mediaKind: string) => void; kind?: "image" | "video" | "all" }) {
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const [alt, setAlt] = useState("");
  const { data = [] } = useQuery({ queryKey: ["os-media-picker"], queryFn: async () => {
    const { data, error } = await supabase.from("media").select("id, filename, url, alt_text, media_kind").eq("is_archived", false).order("created_at", { ascending: false }).limit(30);
    if (error) throw error;
    return data ?? [];
  }});
  const upload = useMutation({ mutationFn: (file: File) => uploadMedia(file, alt, session?.userId), onSuccess: (item) => { onPick(item.url, item.kind); client.invalidateQueries({ queryKey: ["os-media-picker"] }); } });
  const visible = data.filter((item) => kind === "all" || item.media_kind === kind);
  return <div className="border border-[var(--os-border)] bg-[var(--os-surface)] p-3">
    <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
      <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Image description or video title" className="h-9 border border-[var(--os-border)] bg-background px-3 text-xs" />
      <label className="flex h-9 cursor-pointer items-center justify-center gap-2 border border-accent px-3 text-[10px] font-bold uppercase text-accent"><Upload className="size-3" /> Upload<input type="file" accept={kind === "image" ? "image/jpeg,image/png,image/webp,image/avif" : kind === "video" ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"} className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ""; }} /></label>
    </div>
    <div className="mt-3 flex gap-2 overflow-x-auto pb-2">{visible.map((item) => <button key={item.id} type="button" onClick={() => onPick(item.url, item.media_kind)} className="w-28 shrink-0 border border-[var(--os-border)] text-left hover:border-accent">{item.media_kind === "video" ? <div className="grid aspect-video place-items-center bg-background"><Video className="size-5 text-accent" /></div> : <img src={item.url} alt={item.alt_text ?? ""} className="aspect-video w-full object-cover" />}<span className="flex items-center gap-1 truncate p-2 text-[10px] text-muted-foreground"><ImageIcon className="size-3" />{item.filename}</span></button>)}</div>
    {upload.error ? <p className="mt-2 text-xs text-accent">{upload.error.message}</p> : null}
  </div>;
}