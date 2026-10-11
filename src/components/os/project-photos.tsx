import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { Upload } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { MEDIA_CATEGORIES } from "@/components/os/media-project-links";
import { OsCard, OsEmpty } from "@/components/os/os-ui";

const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "video/mp4", "video/webm", "video/quicktime"];
const PROJECT_CATS = MEDIA_CATEGORIES.filter(([v]) => v !== "website");

type Upload = { name: string; status: "uploading" | "done" | "error"; message?: string };

/** Private project photos: stored in a private bucket, shown through short-lived signed links. */
export function ProjectPhotos({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const input = useRef<HTMLInputElement>(null);
  const [album, setAlbum] = useState("General");
  const [category, setCategory] = useState("progress");
  const [filterAlbum, setFilterAlbum] = useState("all");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const key = ["project-photos", projectId];

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data: links, error: e } = await supabase
        .from("media_project_links")
        .select("id, album, media:media_id(id, filename, storage_path, mime_type, media_kind, category, visibility, url, is_archived, created_at)")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });
      if (e) throw e;
      const rows = (links ?? []).filter((l) => l.media && !(l.media as { is_archived: boolean }).is_archived);
      const privatePaths = rows
        .map((l) => l.media as { visibility: string; storage_path: string | null })
        .filter((m) => m.visibility === "private" && m.storage_path)
        .map((m) => m.storage_path!);
      const signed = new Map<string, string>();
      if (privatePaths.length) {
        const { data: urls } = await supabase.storage.from("project-media").createSignedUrls(privatePaths, 3600);
        for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
      }
      return rows.map((l) => {
        const m = l.media as { id: string; filename: string; storage_path: string | null; media_kind: string; category: string; visibility: string; url: string };
        return { linkId: l.id, album: l.album, ...m, src: m.visibility === "private" ? signed.get(m.storage_path ?? "") ?? "" : m.url };
      });
    },
  });

  const albums = useMemo(() => Array.from(new Set(["General", ...(data ?? []).map((p) => p.album)])), [data]);
  const shown = (data ?? []).filter((p) => filterAlbum === "all" || p.album === filterAlbum);

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      setUploads(files.map((f) => ({ name: f.name, status: "uploading" })));
      const mark = (name: string, patch: Partial<Upload>) =>
        setUploads((u) => u.map((x) => (x.name === name ? { ...x, ...patch } : x)));
      for (const file of files) {
        try {
          if (!ALLOWED.includes(file.type)) throw new Error("Unsupported file type");
          if (file.size > 100 * 1024 * 1024) throw new Error("Larger than 100 MB");
          const safe = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
          const path = `projects/${projectId}/${crypto.randomUUID()}-${safe}`;
          const { error: up } = await supabase.storage.from("project-media").upload(path, file, { contentType: file.type });
          if (up) throw up;
          const { data: m, error: me } = await supabase
            .from("media")
            .insert({
              filename: file.name,
              url: "private",
              alt_text: file.name.replace(/\.[^.]+$/, ""),
              mime_type: file.type,
              size_bytes: file.size,
              uploaded_by: session?.userId ?? null,
              storage_path: path,
              media_kind: file.type.startsWith("video/") ? "video" : "image",
              category,
              visibility: "private",
            })
            .select("id")
            .single();
          if (me) throw me;
          const { error: le } = await supabase
            .from("media_project_links")
            .insert({ media_id: m.id, project_id: projectId, album: album.trim() || "General", linked_by: session?.userId ?? null });
          if (le) throw le;
          mark(file.name, { status: "done" });
        } catch (err) {
          mark(file.name, { status: "error", message: (err as Error).message });
        }
      }
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });

  const pick = (list: FileList | null) => list && list.length && upload.mutate(Array.from(list));
  const field = "h-10 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground";

  return (
    <div className="space-y-4">
      <OsCard>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted-foreground">
            Album
            <input list={`albums-${projectId}`} value={album} onChange={(e) => setAlbum(e.target.value)} className={`${field} mt-1 block w-44`} />
            <datalist id={`albums-${projectId}`}>{albums.map((a) => <option key={a} value={a} />)}</datalist>
          </label>
          <label className="text-xs text-muted-foreground">
            Type
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} mt-1 block`}>
              {PROJECT_CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files); }}
          className={`mt-3 flex w-full flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-sm transition-colors ${
            dragging ? "border-accent text-accent" : "border-[var(--os-border)] text-muted-foreground"
          }`}
        >
          <Upload className="h-5 w-5" aria-hidden />
          Drop photos or videos here, or tap to choose. They stay private to the team.
        </button>
        <input ref={input} type="file" multiple accept={ALLOWED.join(",")} className="hidden" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        {uploads.length ? (
          <ul className="mt-3 space-y-1 text-xs">
            {uploads.map((u) => (
              <li key={u.name} className={u.status === "error" ? "text-destructive" : "text-muted-foreground"}>
                {u.name} — {u.status === "uploading" ? "uploading…" : u.status === "done" ? "saved" : `failed: ${u.message}`}
              </li>
            ))}
          </ul>
        ) : null}
      </OsCard>

      <div className="flex flex-wrap gap-1.5">
        {["all", ...albums].map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={filterAlbum === a}
            onClick={() => setFilterAlbum(a)}
            className={`rounded-full border px-3 py-1 text-xs ${filterAlbum === a ? "border-accent bg-accent text-accent-foreground" : "border-[var(--os-border)] text-muted-foreground"}`}
          >
            {a === "all" ? "All albums" : a}
          </button>
        ))}
      </div>

      {isLoading ? <p className="text-sm text-muted-foreground">Loading photos…</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive">{(error as Error).message}</p> : null}
      {!isLoading && shown.length === 0 ? <OsEmpty message="No photos in this album yet." /> : null}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((p) => (
          <li key={p.linkId} className="overflow-hidden rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)]">
            {p.media_kind === "video" ? (
              <video src={p.src} controls preload="metadata" className="aspect-square w-full object-cover" />
            ) : (
              <a href={p.src} target="_blank" rel="noreferrer">
                <img src={p.src} alt={p.filename} loading="lazy" className="aspect-square w-full object-cover" />
              </a>
            )}
            <div className="p-2 text-xs">
              <p className="truncate text-foreground">{p.filename}</p>
              <p className="text-muted-foreground">{p.album} · {PROJECT_CATS.find(([v]) => v === p.category)?.[1] ?? p.category}{p.visibility === "private" ? " · Private" : ""}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
