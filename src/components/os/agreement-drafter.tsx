import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Loader2, Sparkles, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { draftAgreementFn } from "@/lib/ops/ai-ops.functions";

import { OsCard } from "./os-ui";

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AgreementDrafter() {
  const qc = useQueryClient();
  const [docType, setDocType] = useState<"client_contract" | "design_agreement">("client_contract");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<{ title: string; body_markdown: string } | null>(null);

  const recent = useQuery({
    queryKey: ["os", "generated_documents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("generated_documents")
        .select("id, title, document_type, status, body_markdown, created_at")
        .order("created_at", { ascending: false })
        .limit(12);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const draft = useMutation({
    mutationFn: async () => {
      if (title.trim().length < 2) throw new Error("Enter a document title");
      if (notes.trim().length < 5) throw new Error("Paste or upload notes first");
      return await draftAgreementFn({ data: { documentType: docType, title: title.trim(), notes: notes.trim() } });
    },
    onSuccess: (saved) => {
      setPreview({ title: saved.title, body_markdown: saved.body_markdown });
      toast.success("Draft created and saved");
      void qc.invalidateQueries({ queryKey: ["os", "generated_documents"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const onUploadNotes = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${text}` : text));
    if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ""));
    toast.success(`Loaded notes from ${file.name}`);
  };

  return (
    <OsCard className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg text-foreground">AI Contract & Design Agreement Drafter</h2>
          <p className="text-xs text-muted-foreground">
            Paste or upload project notes to generate a DPG Outdoor Living contract or design agreement in seconds.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-1.5 text-xs font-medium text-foreground hover:border-[var(--os-accent)]">
          <Upload className="size-3.5" /> Upload notes (.txt / .md)
          <input type="file" accept=".txt,.md,text/plain,text/markdown" className="hidden" onChange={(e) => void onUploadNotes(e.target.files?.[0])} />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <select
          value={docType}
          onChange={(e) => setDocType(e.target.value as "client_contract" | "design_agreement")}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="client_contract">Client Contract</option>
          <option value="design_agreement">Design Agreement</option>
        </select>
        <Input placeholder="Title (e.g. Alvarez Backyard Design Agreement)" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>

      <Textarea
        placeholder="Paste client details, scope notes, timeline, deposit terms, or special conditions…"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={4}
      />

      <div className="flex items-center gap-2">
        <Button disabled={draft.isPending} onClick={() => draft.mutate()} className="gap-1.5">
          {draft.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          {draft.isPending ? "Drafting…" : "Draft in seconds"}
        </Button>
        {preview ? (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => downloadMarkdown(`${preview.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`, preview.body_markdown)}
          >
            <Download className="size-3.5" /> Download draft
          </Button>
        ) : null}
      </div>

      {preview ? (
        <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-4 text-xs text-foreground">
          {preview.body_markdown}
        </pre>
      ) : null}

      {(recent.data ?? []).length > 0 ? (
        <div className="space-y-1.5 border-t border-[var(--os-border)] pt-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saved AI Drafts</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(recent.data ?? []).map((doc) => (
              <div key={doc.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-xs">
                <button type="button" className="flex min-w-0 items-center gap-1.5 text-left" onClick={() => setPreview({ title: doc.title, body_markdown: doc.body_markdown })}>
                  <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium text-foreground">{doc.title}</span>
                </button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => downloadMarkdown(`${doc.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`, doc.body_markdown)}
                >
                  <Download className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </OsCard>
  );
}