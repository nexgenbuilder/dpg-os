import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, X } from "lucide-react";
import { useState } from "react";

import { OsButton } from "@/components/os/os-form";
import { OsCard, OsEmpty, OsSectionTitle } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { isCustomerSafe, visibilityLabel } from "@/lib/media/media-rules";

/** Media attached to one proposal version. Only client-shareable or website assets can be picked. */
export function ProposalMediaPanel({ versionId, locked }: { versionId: string; locked: boolean }) {
  const qc = useQueryClient();
  const [pick, setPick] = useState("");
  const key = ["proposal-media", versionId];
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [links, pool] = await Promise.all([
        supabase
          .from("media_proposal_links")
          .select("id, media:media_id(id, filename, url, visibility, is_archived, storage_path, storage_bucket, media_kind)")
          .eq("estimate_version_id", versionId),
        supabase
          .from("media")
          .select("id, filename, visibility, is_archived, media_kind")
          .in("visibility", ["client", "public"])
          .eq("is_archived", false)
          .order("created_at", { ascending: false })
          .limit(300),
      ]);
      type M = { id: string; filename: string; url: string; visibility: string; is_archived: boolean; storage_path: string | null; storage_bucket: string; media_kind: string };
      const items = (links.data ?? []).map((l) => ({ linkId: l.id, ...(l.media as unknown as M) }));
      const out = [];
      for (const m of items) {
        let src = m.visibility === "public" ? m.url : "";
        if (!src && m.storage_path) {
          const { data: s } = await supabase.storage.from(m.storage_bucket).createSignedUrl(m.storage_path, 3600);
          src = s?.signedUrl ?? "";
        }
        out.push({ ...m, src, safe: isCustomerSafe(m.visibility, m.is_archived) });
      }
      return { items: out, pool: pool.data ?? [] };
    },
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  const attach = useMutation({
    mutationFn: async (mediaId: string) => {
      const { error } = await supabase.from("media_proposal_links").insert({ media_id: mediaId, estimate_version_id: versionId });
      if (error) throw error;
    },
    onSuccess: () => { setPick(""); refresh(); },
  });
  const detach = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("media_proposal_links").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const attached = new Set(data?.items.map((i) => i.id));
  return (
    <OsCard>
      <div className="flex items-center justify-between gap-2">
        <OsSectionTitle>Proposal media</OsSectionTitle>
        <Link to="/os/media" className="text-xs text-accent">Open Media Studio</Link>
      </div>
      {data?.items.length ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {data.items.map((m) => (
            <div key={m.linkId} className="relative overflow-hidden rounded-lg border border-[var(--os-border)]">
              {m.src && m.media_kind === "image" ? <img src={m.src} alt={m.filename} className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center"><ImageIcon className="size-5 text-muted-foreground" /></div>}
              <p className="truncate p-2 text-xs">{m.filename}</p>
              {!m.safe ? <p className="px-2 pb-2 text-[10px] text-destructive">{visibilityLabel(m.visibility)} — not shown to the customer</p> : null}
              {!locked ? (
                <button aria-label={`Detach ${m.filename}`} onClick={() => detach.mutate(m.linkId)} className="absolute right-1 top-1 rounded bg-background/80 p-1"><X className="size-3" /></button>
              ) : null}
            </div>
          ))}
        </div>
      ) : <OsEmpty message="No media attached yet." />}
      {!locked ? (
        <div className="mt-3 flex gap-2">
          <select aria-label="Attach client-shareable media" value={pick} onChange={(e) => setPick(e.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm">
            <option value="">Attach client-shareable media…</option>
            {data?.pool.filter((m) => !attached.has(m.id)).map((m) => <option key={m.id} value={m.id}>{m.filename} · {visibilityLabel(m.visibility)}</option>)}
          </select>
          <OsButton disabled={!pick || attach.isPending} onClick={() => attach.mutate(pick)}>Attach</OsButton>
        </div>
      ) : <p className="mt-3 text-xs text-muted-foreground">This version is locked; its media cannot change.</p>}
      {attach.error || detach.error ? <p role="alert" className="mt-2 text-xs text-destructive">{(attach.error ?? detach.error)?.message}</p> : null}
    </OsCard>
  );
}
