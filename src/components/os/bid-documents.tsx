import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText } from "lucide-react";

import { OsCard } from "@/components/os/os-ui";
import { OsButton, OsInput, OsSelect, OsTextarea } from "@/components/os/os-form";
import { supabase } from "@/integrations/supabase/client";
import { readBidDocumentFn } from "@/lib/bid-docs/bid-docs.functions";

const KINDS = [
  ["PLAN", "Plan"], ["SURVEY", "Survey"], ["QUOTE", "Quote"], ["SITE_NOTES", "Site notes"], ["CUSTOMER", "Customer info"], ["OTHER", "Other"],
] as const;
const kindLabel = (k: string) => KINDS.find(([v]) => v === k)?.[1] ?? k;

/** Private documents for one estimate. Only people who can edit estimates see them. */
export function BidDocuments({ estimateId }: { estimateId: string }) {
  const qc = useQueryClient();
  const key = ["bid-documents", estimateId];
  const read = useServerFn(readBidDocumentFn);
  const { data = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bid_documents")
        .select("id, title, kind, content_text, storage_path, mime_type, created_at")
        .eq("estimate_id", estimateId)
        .eq("archived", false)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("PLAN");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const add = useMutation({
    mutationFn: async () => {
      let storage_path: string | null = null;
      let content = text.trim() || null;
      if (file) {
        storage_path = `${estimateId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const up = await supabase.storage.from("bid-documents").upload(storage_path, file, { contentType: file.type });
        if (up.error) throw up.error;
        if (!content && (file.type.startsWith("text/") || /\.(txt|md|csv)$/i.test(file.name))) content = (await file.text()).slice(0, 100000);
      }
      const { data, error } = await supabase.from("bid_documents").insert({
        estimate_id: estimateId, title: title.trim() || file?.name || "Document", kind, content_text: content,
        storage_path, mime_type: file?.type || null, size_bytes: file?.size ?? null,
      }).select("id, mime_type, content_text").single();
      if (error) throw error;
      if (!data.content_text && data.mime_type && (data.mime_type === "application/pdf" || data.mime_type.startsWith("image/")))
        await read({ data: { id: data.id } });
    },
    onSuccess: () => { setTitle(""); setText(""); setFile(null); void refresh(); },
  });
  const reread = useMutation({ mutationFn: (id: string) => read({ data: { id } }), onSuccess: () => void refresh() });
  const archive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("bid_documents").update({ archived: true }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void refresh(),
  });
  const download = async (path: string) => {
    const { data } = await supabase.storage.from("bid-documents").createSignedUrl(path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  };
  const err = add.error || reread.error || archive.error;

  return (
    <OsCard className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><FileText className="size-4 text-accent" /> Project documents</h2>
        <p className="text-xs text-muted-foreground">Internal only · Ask DPG quotes these by title</p>
      </div>
      {data.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No documents yet. Add plans, surveys, quotes or site notes.</p> : null}
      <ul className="mt-3 space-y-2">
        {data.map((d) => (
          <li key={d.id} className="rounded-lg border border-[var(--os-border)] p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button className="text-left font-medium hover:underline" onClick={() => setOpen(open === d.id ? null : d.id)}>
                {d.title} <span className="text-xs font-normal text-muted-foreground">· {kindLabel(d.kind)} · {d.content_text ? "readable" : "no text yet"}</span>
              </button>
              <div className="flex gap-2">
                {d.storage_path ? <OsButton variant="ghost" onClick={() => download(d.storage_path!)}>Open file</OsButton> : null}
                {d.storage_path && !d.content_text ? <OsButton variant="ghost" disabled={reread.isPending} onClick={() => reread.mutate(d.id)}>Read with AI</OsButton> : null}
                <OsButton variant="ghost" disabled={archive.isPending} onClick={() => archive.mutate(d.id)}>Archive</OsButton>
              </div>
            </div>
            {open === d.id && d.content_text ? <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-xs text-muted-foreground">{d.content_text}</pre> : null}
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_160px]">
        <OsInput aria-label="Document title" placeholder="Title (e.g. Site plan A1)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <OsSelect aria-label="Document type" value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </OsSelect>
      </div>
      <input aria-label="Document file" type="file" accept=".pdf,image/*,.txt,.md,.csv" className="mt-2 block w-full text-sm text-muted-foreground" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <OsTextarea aria-label="Document text" rows={3} className="mt-2" placeholder="Or paste notes / text here. PDFs and photos are read with AI after upload." value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex justify-end">
        <OsButton disabled={(!file && !text.trim()) || add.isPending} onClick={() => add.mutate()}>{add.isPending ? "Saving…" : "Add document"}</OsButton>
      </div>
      {err ? <p role="alert" className="mt-2 text-sm text-destructive">{(err as Error).message}</p> : null}
    </OsCard>
  );
}
