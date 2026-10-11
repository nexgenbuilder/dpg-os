import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText } from "lucide-react";
import { useState } from "react";

import { OsButton, OsSelect } from "@/components/os/os-form";
import { supabase } from "@/integrations/supabase/client";
import { generateProposalPdf, proposalDocumentUrl } from "@/lib/proposals/documents.functions";
import { PROPOSAL_TEMPLATES, type ProposalTemplate } from "@/lib/proposals/pdf-template";

export function ProposalDocumentsPanel({ versionId, enabled }: { versionId: string; enabled: boolean }) {
  const qc = useQueryClient();
  const generate = useServerFn(generateProposalPdf);
  const getUrl = useServerFn(proposalDocumentUrl);
  const [template, setTemplate] = useState<ProposalTemplate>("luxury");
  const docs = useQuery({
    queryKey: ["proposal-documents", versionId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposal_documents")
        .select("id, template, page_count, byte_size, sha256, created_at, status")
        .eq("version_id", versionId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const run = useMutation({
    mutationFn: () => generate({ data: { versionId, template } }),
    onSuccess: async (doc) => {
      await qc.invalidateQueries({ queryKey: ["proposal-documents", versionId] });
      const { url } = await getUrl({ data: { documentId: doc.id } });
      window.open(url, "_blank", "noopener");
    },
  });
  const open = async (id: string) => {
    const { url } = await getUrl({ data: { documentId: id } });
    window.open(url, "_blank", "noopener");
  };

  return (
    <div className="no-print mb-5 rounded-lg border border-[var(--os-border)] bg-[var(--os-card)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <OsSelect aria-label="Document style" value={template} onChange={(e) => setTemplate(e.target.value as ProposalTemplate)} className="w-52">
          {PROPOSAL_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </OsSelect>
        <OsButton disabled={!enabled || run.isPending} onClick={() => run.mutate()} title={enabled ? "Create a stored, branded PDF" : "Approve this version first"}>
          <FileText className="size-4" />
          {run.isPending ? "Generating…" : "Generate final PDF"}
        </OsButton>
        {!enabled && <span className="text-xs text-muted-foreground">Final PDFs are available once this version is approved.</span>}
        {run.error && <span className="text-xs text-destructive">{(run.error as Error).message}</span>}
      </div>
      {(docs.data?.length ?? 0) > 0 && (
        <ul className="mt-3 divide-y divide-[var(--os-border)] text-sm">
          {docs.data!.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="font-medium">{new Date(d.created_at).toLocaleString()}</span>
              <span className="text-muted-foreground">{d.template} · {d.page_count} pages · {Math.round(d.byte_size / 1024)} KB</span>
              <span className="font-mono text-xs text-muted-foreground" title={d.sha256}>{d.sha256.slice(0, 10)}</span>
              <OsButton variant="ghost" className="ml-auto" onClick={() => void open(d.id)}>
                <Download className="size-4" /> Download
              </OsButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
