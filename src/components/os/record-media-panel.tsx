import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Images, Lock, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { DuplicateMediaError, uploadLibraryMedia } from "@/lib/media/library-upload";
import { isCustomerSafeVisibility, type RecordMediaKind } from "@/lib/media/record-media";
import { OsCard, OsEmpty, OsPill, OsSectionTitle } from "@/components/os/os-ui";

export function RecordMediaPanel({
  recordType,
  recordId,
  projectId,
  locked = false,
}: {
  recordType: RecordMediaKind;
  recordId: string;
  projectId?: string | null;
  locked?: boolean;
}) {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedMediaId, setSelectedMediaId] = useState("");
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);

  const canEdit =
    !locked &&
    Boolean(
      session?.roles.some((r) =>
        ["owner_admin", "admin", "estimator", "project_manager", "sales_rep", "accounting"].includes(r),
      ),
    );

  const { data, isLoading } = useQuery({
    queryKey: ["record-media", recordType, recordId],
    queryFn: async () => {
      const [linksRes, libraryRes] = await Promise.all([
        supabase
          .from("record_media")
          .select("id, media_id, caption, sort_order, media:media_id(id, filename, url, storage_bucket, storage_path, visibility)")
          .eq("record_type", recordType)
          .eq("record_id", recordId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("media")
          .select("id, filename, visibility")
          .eq("is_archived", false)
          .like("mime_type", "image/%")
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
      const links = (linksRes.data ?? []) as Array<{
        id: string;
        media_id: string;
        caption: string | null;
        sort_order: number;
        media: { id: string; filename: string; url: string; storage_bucket: string; storage_path: string; visibility: string } | null;
      }>;
      const urls: Record<string, string> = {};
      for (const link of links) {
        if (!link.media) continue;
        if (link.media.visibility === "public") {
          urls[link.media.id] = link.media.url;
        } else if (link.media.storage_bucket && link.media.storage_path) {
          const { data: signed } = await supabase.storage
            .from(link.media.storage_bucket)
            .createSignedUrl(link.media.storage_path, 3600);
          if (signed?.signedUrl) urls[link.media.id] = signed.signedUrl;
        }
      }
      return { links, library: libraryRes.data ?? [], urls };
    },
  });

  async function attachMedia(mediaId: string, text?: string) {
    const nextOrder = (data?.links.length ?? 0);
    const { error } = await supabase.from("record_media").insert({
      record_type: recordType,
      record_id: recordId,
      media_id: mediaId,
      caption: text?.trim() || null,
      sort_order: nextOrder,
      created_by: session?.userId ?? null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setSelectedMediaId("");
    setCaption("");
    toast.success("Photo attached.");
    void qc.invalidateQueries({ queryKey: ["record-media", recordType, recordId] });
  }

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        try {
          const uploaded = await uploadLibraryMedia(
            file,
            "",
            {
              visibility: "client",
              category: "site_photo",
              album: "General",
              tags: [],
              projectIds: projectId ? [projectId] : [],
              versionIds: recordType === "estimate_version" ? [recordId] : [],
            },
            session?.userId,
          );
          await attachMedia(uploaded.id);
        } catch (err) {
          if (err instanceof DuplicateMediaError) {
            await attachMedia(err.existing.id);
          } else {
            toast.error(err instanceof Error ? err.message : "Upload failed.");
          }
        }
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function move(index: number, delta: -1 | 1) {
    const list = data?.links ?? [];
    const target = list[index + delta];
    const current = list[index];
    if (!current || !target) return;
    await Promise.all([
      supabase.from("record_media").update({ sort_order: target.sort_order }).eq("id", current.id),
      supabase.from("record_media").update({ sort_order: current.sort_order }).eq("id", target.id),
    ]);
    void qc.invalidateQueries({ queryKey: ["record-media", recordType, recordId] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("record_media").delete().eq("id", id);
    if (error) toast.error(error.message);
    else void qc.invalidateQueries({ queryKey: ["record-media", recordType, recordId] });
  }

  return (
    <OsCard>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <OsSectionTitle>
          <span className="inline-flex items-center gap-2">
            <Images className="h-4 w-4 text-accent" /> Attached photos
          </span>
        </OsSectionTitle>
        {locked ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" /> Frozen with this version
          </span>
        ) : null}
      </div>

      {canEdit ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select
            value={selectedMediaId}
            onChange={(e) => setSelectedMediaId(e.target.value)}
            className="min-w-0 flex-1 rounded-md border border-[var(--os-border)] bg-background px-2.5 py-2 text-xs text-foreground"
          >
            <option value="">Pick from Media Studio…</option>
            {(data?.library ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.filename} ({m.visibility === "private" ? "Internal" : m.visibility === "client" ? "Client-shareable" : "Website"})
              </option>
            ))}
          </select>
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Caption (optional)"
            className="w-40 rounded-md border border-[var(--os-border)] bg-background px-2.5 py-2 text-xs text-foreground"
          />
          <button
            type="button"
            disabled={!selectedMediaId}
            onClick={() => void attachMedia(selectedMediaId, caption)}
            className="rounded-md bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground disabled:opacity-50"
          >
            Attach
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleUpload(e.target.files)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--os-border)] px-3 py-2 text-xs font-medium text-foreground hover:border-accent"
          >
            <Upload className="h-3.5 w-3.5" /> {uploading ? "Uploading…" : "Upload"}
          </button>
        </div>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading photos…</p>
      ) : (data?.links ?? []).length === 0 ? (
        <OsEmpty message="No photos attached yet. Only Client-shareable or Website photos appear on customer documents." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.links ?? []).map((link, idx) => {
            const safe = isCustomerSafeVisibility(link.media?.visibility);
            const src = link.media ? data?.urls[link.media.id] : undefined;
            return (
              <div key={link.id} className="overflow-hidden rounded-lg border border-[var(--os-border)]">
                {src ? (
                  <img src={src} alt={link.caption ?? link.media?.filename ?? "Photo"} className="aspect-[4/3] w-full object-cover" />
                ) : null}
                <div className="space-y-1.5 p-2.5 text-xs">
                  <p className="truncate font-medium text-foreground">{link.caption || link.media?.filename}</p>
                  <div className="flex items-center justify-between gap-2">
                    <OsPill label={safe ? "Customer-safe" : "Internal only"} tone={safe ? "accent" : "warn"} />
                    {canEdit ? (
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => void move(idx, -1)} disabled={idx === 0} className="p-1 text-muted-foreground disabled:opacity-30" aria-label="Move up">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => void move(idx, 1)} disabled={idx === (data?.links.length ?? 1) - 1} className="p-1 text-muted-foreground disabled:opacity-30" aria-label="Move down">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => void remove(link.id)} className="p-1 text-muted-foreground hover:text-destructive" aria-label="Remove photo">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </OsCard>
  );
}