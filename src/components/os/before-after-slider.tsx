import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { OsCard, OsEmpty, OsPill, OsSectionTitle } from "@/components/os/os-ui";
import { effectiveComparisonVisibility, validateBeforeAfterPair } from "@/lib/media/record-media";

type MediaRow = {
  id: string;
  filename: string;
  url: string;
  storage_path: string | null;
  storage_bucket: string;
  visibility: string;
};

async function resolveMediaUrls(items: MediaRow[]): Promise<Record<string, string>> {
  const urls: Record<string, string> = {};
  const byBucket = new Map<string, { id: string; path: string }[]>();
  for (const item of items) {
    if (item.visibility === "public") {
      urls[item.id] = item.url;
    } else if (item.storage_bucket && item.storage_path) {
      const list = byBucket.get(item.storage_bucket) ?? [];
      list.push({ id: item.id, path: item.storage_path });
      byBucket.set(item.storage_bucket, list);
    }
  }
  for (const [bucket, entries] of byBucket.entries()) {
    const { data } = await supabase.storage.from(bucket).createSignedUrls(entries.map((e) => e.path), 3600);
    entries.forEach((entry, idx) => {
      const signed = data?.[idx]?.signedUrl;
      if (signed) urls[entry.id] = signed;
    });
  }
  return urls;
}

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = "Before",
  afterLabel = "After",
}: {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
}) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--os-border)] bg-muted select-none">
      <img src={afterUrl} alt={afterLabel} className="h-full w-full object-cover" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={beforeUrl} alt={beforeLabel} className="h-full w-full object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${pos}%` }} />
      <span className="pointer-events-none absolute left-3 top-3 rounded bg-background/85 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-foreground">
        {beforeLabel}
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded bg-background/85 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-foreground">
        {afterLabel}
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        aria-label="Before and after slider"
        onChange={(e) => setPos(Number(e.target.value))}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

export function BeforeAfterComparisonsPanel({ projectId }: { projectId?: string }) {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const canEdit = Boolean(
    session?.roles.some((r) => ["owner_admin", "admin", "project_manager", "estimator", "sales_rep"].includes(r)),
  );
  const [selectedProject, setSelectedProject] = useState(projectId ?? "");
  const [beforeId, setBeforeId] = useState("");
  const [afterId, setAfterId] = useState("");
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);

  const activeProjectId = projectId ?? selectedProject;

  const { data, isLoading } = useQuery({
    queryKey: ["media-comparisons", projectId ?? "all"],
    queryFn: async () => {
      const compQuery = supabase.from("media_comparisons").select("*").order("created_at", { ascending: false });
      if (projectId) compQuery.eq("project_id", projectId);
      const [compsRes, mediaRes, projRes] = await Promise.all([
        compQuery,
        supabase
          .from("media")
          .select("id, filename, url, storage_path, storage_bucket, visibility, mime_type")
          .eq("is_archived", false)
          .like("mime_type", "image/%")
          .order("created_at", { ascending: false })
          .limit(300),
        supabase.from("projects").select("id, name, project_code").order("created_at", { ascending: false }),
      ]);
      const { data: pmRows } = await supabase.from("media_project_links").select("project_id, media_id");
      const mediaRows = (mediaRes.data ?? []) as MediaRow[];
      const urls = await resolveMediaUrls(mediaRows);
      return {
        comparisons: compsRes.data ?? [],
        media: mediaRows,
        projectMedia: pmRows ?? [],
        projects: projRes.data ?? [],
        urls,
      };
    },
  });

  const mediaById = new Map((data?.media ?? []).map((m) => [m.id, m]));
  const projectById = new Map((data?.projects ?? []).map((p) => [p.id, p]));
  const projectMediaIds = new Set(
    (data?.projectMedia ?? []).filter((pm) => pm.project_id === activeProjectId).map((pm) => pm.media_id),
  );
  const projectPhotos = (data?.media ?? []).filter((m) => projectMediaIds.has(m.id));

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const b = mediaById.get(beforeId);
    const a = mediaById.get(afterId);
    const check = validateBeforeAfterPair(
      b ? { id: b.id, project_id: projectMediaIds.has(b.id) ? activeProjectId : null, visibility: b.visibility } : null,
      a ? { id: a.id, project_id: projectMediaIds.has(a.id) ? activeProjectId : null, visibility: a.visibility } : null,
      activeProjectId,
    );
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("media_comparisons").insert({
      project_id: activeProjectId,
      before_media_id: beforeId,
      after_media_id: afterId,
      caption: caption.trim() || null,
      created_by: session?.userId ?? null,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setBeforeId("");
    setAfterId("");
    setCaption("");
    toast.success("Before/after comparison saved.");
    void qc.invalidateQueries({ queryKey: ["media-comparisons"] });
  }

  async function handleDelete(id: string) {
    const { error } = await supabase.from("media_comparisons").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Comparison removed.");
    void qc.invalidateQueries({ queryKey: ["media-comparisons"] });
  }

  return (
    <OsCard>
      <OsSectionTitle>
        <span className="inline-flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-accent" /> Before &amp; after comparisons
        </span>
      </OsSectionTitle>

      {canEdit ? (
        <form onSubmit={handleCreate} className="mb-5 grid gap-3 rounded-lg border border-[var(--os-border)] p-3 sm:grid-cols-2 lg:grid-cols-4">
          {!projectId ? (
            <select
              value={selectedProject}
              onChange={(e) => {
                setSelectedProject(e.target.value);
                setBeforeId("");
                setAfterId("");
              }}
              className="rounded-md border border-[var(--os-border)] bg-background px-2.5 py-2 text-xs text-foreground"
            >
              <option value="">Select project…</option>
              {(data?.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          ) : null}
          <select
            value={beforeId}
            onChange={(e) => setBeforeId(e.target.value)}
            disabled={!activeProjectId}
            className="rounded-md border border-[var(--os-border)] bg-background px-2.5 py-2 text-xs text-foreground disabled:opacity-50"
          >
            <option value="">Before photo…</option>
            {projectPhotos.map((m) => (
              <option key={m.id} value={m.id}>{m.filename}</option>
            ))}
          </select>
          <select
            value={afterId}
            onChange={(e) => setAfterId(e.target.value)}
            disabled={!activeProjectId}
            className="rounded-md border border-[var(--os-border)] bg-background px-2.5 py-2 text-xs text-foreground disabled:opacity-50"
          >
            <option value="">After photo…</option>
            {projectPhotos.map((m) => (
              <option key={m.id} value={m.id}>{m.filename}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Caption (optional)"
              className="min-w-0 flex-1 rounded-md border border-[var(--os-border)] bg-background px-2.5 py-2 text-xs text-foreground"
            />
            <button
              type="submit"
              disabled={saving || !beforeId || !afterId}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-accent px-3 py-2 text-xs font-semibold text-accent-foreground disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> Pair
            </button>
          </div>
        </form>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading comparisons…</p>
      ) : (data?.comparisons ?? []).length === 0 ? (
        <OsEmpty message="No before/after comparisons yet. Pair two photos from the same project above." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(data?.comparisons ?? []).map((comp) => {
            const before = mediaById.get(comp.before_media_id);
            const after = mediaById.get(comp.after_media_id);
            const beforeUrl = data?.urls[comp.before_media_id];
            const afterUrl = data?.urls[comp.after_media_id];
            const vis = effectiveComparisonVisibility(before?.visibility, after?.visibility);
            const proj = projectById.get(comp.project_id);
            if (!beforeUrl || !afterUrl) return null;
            return (
              <div key={comp.id} className="space-y-2 rounded-lg border border-[var(--os-border)] p-3">
                <BeforeAfterSlider beforeUrl={beforeUrl} afterUrl={afterUrl} />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {comp.caption || proj?.name || "Project comparison"}
                    </p>
                    <OsPill
                      label={vis === "public" ? "Website" : vis === "client" ? "Client-shareable" : "Internal"}
                      tone={vis === "public" ? "accent" : "muted"}
                    />
                  </div>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => void handleDelete(comp.id)}
                      aria-label="Remove comparison"
                      className="rounded p-1.5 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </OsCard>
  );
}