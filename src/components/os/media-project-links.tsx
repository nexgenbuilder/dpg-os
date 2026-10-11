import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";

export const MEDIA_CATEGORIES = [
  ["website", "Website / blog"],
  ["before", "Before"],
  ["progress", "Construction progress"],
  ["completed", "Completed project"],
  ["rendering", "Approved rendering"],
  ["marketing", "Marketing"],
  ["proposal", "Proposal media"],
] as const;

/** Category, tags and project links for one stored file. Links reuse the same file — nothing is copied. */
export function MediaProjectLinks({ mediaId }: { mediaId: string }) {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const [pick, setPick] = useState("");
  const key = ["media-links", mediaId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [media, links, projects] = await Promise.all([
        supabase.from("media").select("category, tags").eq("id", mediaId).single(),
        supabase.from("media_project_links").select("id, project_id").eq("media_id", mediaId),
        supabase.from("projects").select("id, name, project_code").order("name").limit(300),
      ]);
      if (media.error) throw media.error;
      return { media: media.data, links: links.data ?? [], projects: projects.data ?? [] };
    },
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  const setMeta = useMutation({
    mutationFn: async (patch: { category?: string; tags?: string[] }) => {
      const { error } = await supabase.from("media").update(patch).eq("id", mediaId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const link = useMutation({
    mutationFn: async (projectId: string) => {
      const { error } = await supabase
        .from("media_project_links")
        .insert({ media_id: mediaId, project_id: projectId, linked_by: session?.userId ?? null });
      if (error) throw error;
    },
    onSuccess: () => {
      setPick("");
      refresh();
    },
  });
  const unlink = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("media_project_links").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const err = setMeta.error ?? link.error ?? unlink.error;
  const projectName = (id: string) => {
    const p = data?.projects.find((x) => x.id === id);
    return p ? `${p.project_code} · ${p.name}` : "Project";
  };
  const linked = new Set((data?.links ?? []).map((l) => l.project_id));
  const field = "mt-1.5 h-10 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground";

  return (
    <div className="space-y-3 rounded-lg border border-[var(--os-border)] p-3">
      <label className="block text-xs text-muted-foreground">
        Category
        <select
          className={field}
          value={data?.media.category ?? "website"}
          onChange={(e) => setMeta.mutate({ category: e.target.value })}
        >
          {MEDIA_CATEGORIES.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-muted-foreground">
        Tags (comma separated)
        <input
          key={(data?.media.tags ?? []).join(",")}
          className={field}
          defaultValue={(data?.media.tags ?? []).join(", ")}
          onBlur={(e) =>
            setMeta.mutate({
              tags: e.target.value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 20),
            })
          }
        />
      </label>
      <div>
        <p className="text-xs text-muted-foreground">Linked projects (same file, no copies)</p>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {(data?.links ?? []).map((l) => (
            <li key={l.id} className="inline-flex items-center gap-1 rounded-full border border-[var(--os-border)] px-2.5 py-1 text-xs">
              {projectName(l.project_id)}
              <button type="button" aria-label="Unlink project" className="text-muted-foreground hover:text-destructive" onClick={() => unlink.mutate(l.id)}>
                ×
              </button>
            </li>
          ))}
          {data && data.links.length === 0 ? <li className="text-xs text-muted-foreground">Not linked to a project.</li> : null}
        </ul>
        <div className="mt-2 flex gap-2">
          <select aria-label="Project to link" className={field + " mt-0"} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Choose a project…</option>
            {(data?.projects ?? []).filter((p) => !linked.has(p.id)).map((p) => (
              <option key={p.id} value={p.id}>{p.project_code} · {p.name}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!pick || link.isPending}
            onClick={() => link.mutate(pick)}
            className="shrink-0 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground disabled:opacity-50"
          >
            Link
          </button>
        </div>
      </div>
      {err ? <p role="alert" className="text-xs text-destructive">{err.message}</p> : null}
    </div>
  );
}
