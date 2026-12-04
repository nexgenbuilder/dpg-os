import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Download, Loader2, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { extractTimesheetFn } from "@/lib/ops/ai-ops.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/os/payroll")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Crew Timesheets & Payroll — DPG OS" },
      { name: "description", content: "Digital append-only crew timesheet ledger and weekly payroll exports." },
      { property: "og:title", content: "Crew Timesheets & Payroll — DPG OS" },
      { property: "og:description", content: "Track in-house construction crew hours and export weekly payroll reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PayrollPage,
});

function PayrollPage() {
  const qc = useQueryClient();
  const [workerName, setWorkerName] = useState("");
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [regularHours, setRegularHours] = useState("8");
  const [overtimeHours, setOvertimeHours] = useState("0");
  const [projectId, setProjectId] = useState("");
  const [notes, setNotes] = useState("");
  const [correctionId, setCorrectionId] = useState("");
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scannedRows, setScannedRows] = useState<
    Array<{ worker_name: string; work_date: string; regular_hours: number; overtime_hours: number; notes: string }>
  >([]);

  async function scanPhoto(file: File | undefined) {
    if (!file) return;
    setScanning(true);
    try {
      const imageDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read photo"));
        reader.readAsDataURL(file);
      });
      const res = await extractTimesheetFn({ data: { imageDataUrl, filename: file.name } });
      if (!res.entries.length) {
        toast.error("No timesheet rows could be read from that photo.");
      } else {
        setScannedRows(res.entries);
        toast.success(`Read ${res.entries.length} timesheet row(s) — review and save below`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read timesheet photo");
    } finally {
      setScanning(false);
    }
  }

  async function saveScannedRows() {
    if (!scannedRows.length) return;
    setSaving(true);
    const { error } = await supabase.from("timesheet_entries").insert(
      scannedRows.map((r) => ({
        worker_name: r.worker_name,
        work_date: r.work_date,
        regular_hours: r.regular_hours,
        overtime_hours: r.overtime_hours,
        notes: r.notes || null,
        entry_kind: "original",
      })),
    );
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setScannedRows([]);
    toast.success("Scanned timesheet entries added to ledger");
    await qc.invalidateQueries({ queryKey: ["timesheet-entries"] });
  }

  const { data: projects = [] } = useQuery({
    queryKey: ["payroll-projects"],
    queryFn: async () => (await supabase.from("projects").select("id, name").order("name")).data ?? [],
  });
  const { data: entries = [] } = useQuery({
    queryKey: ["timesheet-entries"],
    queryFn: async () =>
      (await supabase.from("timesheet_entries").select("*").order("work_date", { ascending: false }).limit(100)).data ?? [],
  });

  const projectOf = (id: string | null) => projects.find((p) => p.id === id)?.name ?? "General";

  async function addEntry(entryKind: "original" | "correction" = "original") {
    const reg = Number(regularHours);
    const ot = Number(overtimeHours);
    if (!workerName.trim()) { toast.error("Enter crew member name."); return; }
    if (Number.isNaN(reg) || reg < 0 || Number.isNaN(ot) || ot < 0) { toast.error("Hours must be 0 or higher."); return; }
    setSaving(true);
    const { error } = await supabase.from("timesheet_entries").insert({
      worker_name: workerName.trim(),
      project_id: projectId || null,
      work_date: workDate,
      regular_hours: reg,
      overtime_hours: ot,
      entry_kind: entryKind,
      corrects_entry_id: entryKind === "correction" ? correctionId : null,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    setCorrectionId("");
    setWorkerName("");
    setNotes("");
    await qc.invalidateQueries({ queryKey: ["timesheet-entries"] });
    toast.success("Timesheet entry added to the permanent ledger.");
  }

  function exportCsv() {
    const header = ["Date", "Crew Member", "Project", "Regular Hours", "Overtime Hours", "Kind", "Notes"];
    const lines = [
      header.join(","),
      ...entries.map((e) =>
        [
          e.work_date,
          `"${e.worker_name.replace(/"/g, '""')}"`,
          `"${projectOf(e.project_id).replace(/"/g, '""')}"`,
          e.regular_hours,
          e.overtime_hours,
          e.entry_kind,
          `"${(e.notes ?? "").replace(/"/g, '""')}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `DPG-payroll-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15_000);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Crew Timesheets & Payroll</h1>
          <p className="text-sm text-muted-foreground">
            Permanent digital hours ledger for in-house crews. Corrections are recorded as new entries and never overwrite history.
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={entries.length === 0}>
          <Download className="mr-1.5 h-4 w-4" /> Export CSV
        </Button>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Log crew hours</CardTitle>
          <CardDescription>Record regular and overtime hours by worker and project.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Input placeholder="Crew member name" value={workerName} onChange={(e) => setWorkerName(e.target.value)} />
          <Input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} />
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">General / Shop</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <Input type="number" min="0" step="0.25" placeholder="Regular hrs" value={regularHours} onChange={(e) => setRegularHours(e.target.value)} />
          <Input type="number" min="0" step="0.25" placeholder="Overtime hrs" value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} />
          <Input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <label className="sm:col-span-3">Entry to correct
            <select value={correctionId} onChange={e => {
              const entry = entries.find(row => row.id === e.target.value);
              setCorrectionId(entry?.id ?? "");
              if (entry) {
                setWorkerName(entry.worker_name); setWorkDate(entry.work_date); setProjectId(entry.project_id ?? "");
                setRegularHours(String(entry.regular_hours)); setOvertimeHours(String(entry.overtime_hours));
              }
            }}>
              <option value="">New entry</option>
              {entries.filter(entry => !entries.some(row => row.corrects_entry_id === entry.id)).map(entry =>
                <option key={entry.id} value={entry.id}>{entry.work_date} · {entry.worker_name} · {entry.regular_hours}h + {entry.overtime_hours}h OT · {entry.id.slice(0,8)}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <Button disabled={saving || !!correctionId} onClick={() => void addEntry("original")}>
              <Plus className="mr-1.5 h-4 w-4" /> Add entry
            </Button>
            <Button variant="outline" disabled={saving || !correctionId} onClick={() => void addEntry("correction")}>
              Add correction entry
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent">
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {scanning ? "Reading photo…" : "Scan timesheet photo"}
              <input type="file" accept="image/*" className="hidden" disabled={scanning} onChange={(e) => void scanPhoto(e.target.files?.[0])} />
            </label>
          </div>
          {scannedRows.length > 0 ? (
            <div className="mt-4 space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">Review scanned rows ({scannedRows.length})</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setScannedRows([])}>Discard</Button>
                  <Button size="sm" disabled={saving} onClick={() => void saveScannedRows()}>Save all to ledger</Button>
                </div>
              </div>
              {scannedRows.map((row, idx) => (
                <div key={`${row.worker_name}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs">
                  <span><strong>{row.worker_name}</strong> · {row.work_date}{row.notes ? ` · ${row.notes}` : ""}</span>
                  <span>{row.regular_hours}h reg / {row.overtime_hours}h OT</span>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ledger ({entries.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No timesheet entries recorded yet.</p>
          ) : (
            entries.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-0">
                <div>
                  <span className="font-medium">{e.worker_name}</span> · {projectOf(e.project_id)} · {e.work_date}
                  {e.notes && <p className="text-xs text-muted-foreground">{e.notes}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={e.entry_kind === "correction" ? "outline" : "secondary"}>{e.entry_kind}</Badge>
                  <span className="font-medium">{e.regular_hours}h reg / {e.overtime_hours}h OT</span>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}