import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Download, FileText, History, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useOsSession } from "@/lib/os-session";
import { AgreementDrafter } from "@/components/os/agreement-drafter";
import {
  TEMPLATE_CATEGORY_LABELS,
  buildBlankTemplatePdf,
  type TemplateCategory,
  type TemplateKey,
} from "@/lib/library/templates";
import {
  getTemplateSignedUrl,
  registerUploadedTemplateVersion,
} from "@/lib/library/library.functions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type TemplateRow = Database["public"]["Tables"]["document_templates"]["Row"];

export const Route = createFileRoute("/_authenticated/os/library")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Document Library — DPG OS" },
      { name: "description", content: "DPG Outdoor Living blank PDF templates and official document versions." },
      { property: "og:title", content: "Document Library — DPG OS" },
      { property: "og:description", content: "Blank DPG templates for estimates, contracts, work orders, material lists, invoices, payroll and expenses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OsLibraryPage,
});

async function deliverPdf(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type || "application/pdf" });
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const CATEGORIES: { value: "all" | TemplateCategory; label: string }[] = [
  { value: "all", label: "All templates" },
  { value: "sales", label: TEMPLATE_CATEGORY_LABELS.sales },
  { value: "operations", label: TEMPLATE_CATEGORY_LABELS.operations },
  { value: "financials", label: TEMPLATE_CATEGORY_LABELS.financials },
  { value: "payroll", label: TEMPLATE_CATEGORY_LABELS.payroll },
];

function OsLibraryPage() {
  const { data: session } = useOsSession();
  const roles = session?.roles ?? [];
  const isAdmin = roles.includes("owner_admin") || roles.includes("admin");
  const qc = useQueryClient();
  const getSignedUrlFn = useServerFn(getTemplateSignedUrl);
  const registerVersionFn = useServerFn(registerUploadedTemplateVersion);

  const [category, setCategory] = useState<"all" | TemplateCategory>("all");
  const [expandedHistory, setExpandedHistory] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTarget, setUploadTarget] = useState<TemplateRow | null>(null);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["document-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("document_templates")
        .select("*")
        .order("version_number", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const grouped = new Map<string, TemplateRow[]>();
  for (const row of rows) {
    const list = grouped.get(row.template_key) ?? [];
    list.push(row);
    grouped.set(row.template_key, list);
  }

  const activeTemplates = Array.from(grouped.values())
    .map((versions) => versions.find((v) => v.is_active) ?? versions[0])
    .filter((v): v is TemplateRow => Boolean(v))
    .filter((v) => category === "all" || v.category === category);

  async function handleDownload(row: TemplateRow) {
    setBusyId(row.id);
    try {
      if (row.source_type === "uploaded" && row.storage_path) {
        const { url } = await getSignedUrlFn({ data: { storagePath: row.storage_path } });
        const res = await fetch(url);
        if (!res.ok) throw new Error("Could not download template file");
        const blob = await res.blob();
        await deliverPdf(blob, row.original_filename ?? `${row.template_key}-v${row.version_number}.pdf`);
      } else {
        const bytes = await buildBlankTemplatePdf(row.template_key as TemplateKey, row.version_number);
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
        await deliverPdf(blob, `DPG-${row.template_key}-v${row.version_number}.pdf`);
      }
      toast.success(`Downloaded ${row.title} (v${row.version_number})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Download failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file || !uploadTarget) return;
    setBusyId(uploadTarget.id);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
      const path = `${uploadTarget.template_key}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: upErr } = await supabase.storage
        .from("document-templates")
        .upload(path, file, { contentType: file.type || (ext === "pdf" ? "application/pdf" : "application/octet-stream") });
      if (upErr) throw upErr;

      await registerVersionFn({
        data: {
          templateKey: uploadTarget.template_key,
          title: uploadTarget.title,
          category: uploadTarget.category as TemplateCategory,
          description: uploadTarget.description,
          storagePath: path,
          originalFilename: file.name,
          mimeType: file.type || "application/pdf",
        },
      });
      await qc.invalidateQueries({ queryKey: ["document-templates"] });
      toast.success(`Uploaded new version of ${uploadTarget.title}. Previous versions are kept in history.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusyId(null);
      setUploadTarget(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Document Library</h1>
          <p className="text-sm text-muted-foreground">
            Blank DPG templates ready to download as PDFs. Older versions are kept whenever a new official copy is uploaded.
          </p>
        </div>
      </header>

      <AgreementDrafter />

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <Button
            key={c.value}
            size="sm"
            variant={category === c.value ? "default" : "outline"}
            onClick={() => setCategory(c.value)}
          >
            {c.label}
          </Button>
        ))}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => void handleFileSelected(e.target.files?.[0])}
      />

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading templates…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {activeTemplates.map((tpl) => {
            const versions = grouped.get(tpl.template_key) ?? [tpl];
            const showHistory = expandedHistory === tpl.template_key;
            return (
              <Card key={tpl.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-primary" />
                      <CardTitle className="text-base">{tpl.title}</CardTitle>
                    </div>
                    <Badge variant={tpl.source_type === "uploaded" ? "default" : "secondary"}>
                      v{tpl.version_number} · {tpl.source_type === "uploaded" ? "DPG Official" : "Starter"}
                    </Badge>
                  </div>
                  <CardDescription>{tpl.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === tpl.id}
                      onClick={() => void handleDownload(tpl)}
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      {busyId === tpl.id ? "Preparing…" : "Download PDF"}
                    </Button>
                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === tpl.id}
                        onClick={() => {
                          setUploadTarget(tpl);
                          fileInputRef.current?.click();
                        }}
                      >
                        <Upload className="mr-1.5 h-3.5 w-3.5" />
                        Upload new version
                      </Button>
                    )}
                    {versions.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setExpandedHistory(showHistory ? null : tpl.template_key)}
                      >
                        <History className="mr-1.5 h-3.5 w-3.5" />
                        {versions.length} versions
                      </Button>
                    )}
                  </div>
                  {showHistory && (
                    <div className="space-y-1.5 border-t pt-2 text-xs">
                      {versions.map((v) => (
                        <div key={v.id} className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">
                            v{v.version_number} ({v.source_type === "uploaded" ? v.original_filename ?? "Uploaded" : "Starter"})
                            {v.is_active ? " — Current" : ""}
                          </span>
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => void handleDownload(v)}>
                            Download
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}