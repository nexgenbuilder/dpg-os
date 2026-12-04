import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Check, ExternalLink, Lock, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { WorkspaceRecordRef } from "@/lib/assistant/workspace";

const LOCKED_VERSION_STATUSES = new Set(["approved_for_proposal", "sent", "superseded", "accepted", "rejected"]);
const fmtMoney = (n: number | null | undefined) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(n ?? 0));

export function WorkspaceRecordView({ record }: { record: WorkspaceRecordRef }) {
  if (record.kind === "estimate") return <EstimatePaneView id={record.id} />;
  if (record.kind === "proposal") return <ProposalPaneView id={record.id} />;
  if (record.kind === "invoice") return <InvoicePaneView id={record.id} />;
  if (record.kind === "change_order") return <ChangeOrderPaneView id={record.id} />;
  return <WorkOrderPaneView id={record.id} />;
}

function EstimatePaneView({ id }: { id: string }) {
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState("");

  const q = useQuery({
    queryKey: ["workspace", "estimate", id],
    queryFn: async () => {
      const { data: est, error } = await supabase.from("estimates").select("id, name, estimate_code, description").eq("id", id).maybeSingle();
      if (error || !est) return null;
      const { data: versions } = await supabase
        .from("estimate_versions")
        .select("id, version_number, status")
        .eq("estimate_id", id)
        .order("version_number", { ascending: false })
        .limit(5);
      const active = versions?.[0] ?? null;
      const { data: scopes } = active
        ? await supabase
            .from("estimate_scopes")
            .select("id, name, quantity, unit_code, commercial_class, execution_method")
            .eq("version_id", active.id)
            .order("sort_order", { ascending: true })
        : { data: [] };
      const { data: actions } = await supabase
        .from("ai_actions")
        .select("id, prompt, result, created_at")
        .eq("action_type", "change_draft_scope")
        .order("created_at", { ascending: false })
        .limit(5);
      return { est, active, scopes: scopes ?? [], actions: actions ?? [] };
    },
  });

  const saveScope = useMutation({
    mutationFn: async ({ scopeId, quantity }: { scopeId: string; quantity: number }) => {
      const { error } = await supabase.from("estimate_scopes").update({ quantity }).eq("id", scopeId);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setEditingId(null);
      toast.success("Scope updated");
      void qc.invalidateQueries({ queryKey: ["workspace", "estimate", id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (q.isPending) return <p className="p-4 text-sm text-muted-foreground">Loading estimate…</p>;
  if (!q.data) return <p className="p-4 text-sm text-muted-foreground">Estimate not found or not accessible.</p>;
  const { est, active, scopes, actions } = q.data;
  const locked = active ? LOCKED_VERSION_STATUSES.has(String(active.status)) : false;

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{est.estimate_code}</p>
          <h3 className="font-display text-lg text-foreground">{est.name}</h3>
          {active ? (
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              Version {active.version_number} · <span className="capitalize">{String(active.status).replace(/_/g, " ")}</span>
              {locked ? <Lock className="size-3 text-amber-600" /> : null}
            </p>
          ) : null}
        </div>
        <Button asChild size="sm" variant="outline" className="gap-1">
          <Link to="/os/estimating/$id" params={{ id: est.id }}>
            {locked ? "Start a new draft" : "Full Bid Studio"} <ExternalLink className="size-3.5" />
          </Link>
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Scopes ({scopes.length})</p>
        {scopes.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[var(--os-border)] p-3 text-xs text-muted-foreground">
            No scopes yet. Ask DPG to add a scope or open Bid Studio.
          </p>
        ) : (
          scopes.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">{s.name}</p>
                <p className="text-xs text-muted-foreground">
                  {s.quantity} {s.unit_code} · {String(s.commercial_class)}
                </p>
              </div>
              {!locked ? (
                editingId === s.id ? (
                  <div className="flex items-center gap-1">
                    <Input value={draftQty} onChange={(e) => setDraftQty(e.target.value)} className="h-7 w-20 text-xs" type="number" />
                    <Button
                      size="sm"
                      className="h-7 px-2"
                      disabled={saveScope.isPending}
                      onClick={() => {
                        const n = Number(draftQty);
                        if (!Number.isFinite(n) || n < 0) {
                          toast.error("Enter a valid quantity");
                          return;
                        }
                        saveScope.mutate({ scopeId: s.id, quantity: n });
                      }}
                    >
                      <Check className="size-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setEditingId(s.id); setDraftQty(String(s.quantity ?? 0)); }}>
                    Edit qty
                  </Button>
                )
              ) : null}
            </div>
          ))
        )}
      </div>

      {actions.length > 0 ? (
        <div className="space-y-1.5 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] p-3">
          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <Sparkles className="size-3" /> Recent AI changes
          </p>
          {actions.slice(0, 3).map((a) => (
            <p key={a.id} className="text-xs text-foreground/90">{a.result || a.prompt}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ProposalPaneView({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ["workspace", "proposal", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("estimate_versions")
        .select("id, estimate_id, version_number, status, estimates(name, estimate_code)")
        .eq("id", id)
        .maybeSingle();
      return data;
    },
  });
  if (q.isPending) return <p className="p-4 text-sm text-muted-foreground">Loading proposal…</p>;
  if (!q.data) return <p className="p-4 text-sm text-muted-foreground">Proposal not found.</p>;
  const est = q.data.estimates as unknown as { name?: string; estimate_code?: string } | null;
  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{est?.estimate_code ?? "Proposal"}</p>
        <h3 className="font-display text-lg text-foreground">{est?.name ?? "Proposal"} · v{q.data.version_number}</h3>
        <p className="text-xs capitalize text-muted-foreground">Status: {String(q.data.status).replace(/_/g, " ")}</p>
      </div>
      <Button asChild size="sm" variant="outline" className="gap-1">
        <Link to="/os/proposal/$versionId" params={{ versionId: q.data.id }}>
          Open Proposal Studio <ExternalLink className="size-3.5" />
        </Link>
      </Button>
    </div>
  );
}

function InvoicePaneView({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["workspace", "invoice", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("invoices")
        .select("id, invoice_number, status, subtotal, tax, total, due_date, milestone, notes")
        .eq("id", id)
        .maybeSingle();
      return data;
    },
  });
  const [notes, setNotes] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (nextNotes: string) => {
      const { error } = await supabase.from("invoices").update({ notes: nextNotes }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Invoice notes saved");
      void qc.invalidateQueries({ queryKey: ["workspace", "invoice", id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (q.isPending) return <p className="p-4 text-sm text-muted-foreground">Loading invoice…</p>;
  if (!q.data) return <p className="p-4 text-sm text-muted-foreground">Invoice not found.</p>;
  const currentNotes = notes ?? q.data.notes ?? "";

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{q.data.invoice_number}</p>
          <h3 className="font-display text-lg text-foreground">{fmtMoney(q.data.total)}</h3>
          <p className="text-xs text-muted-foreground">
            Status: <span className="capitalize">{String(q.data.status)}</span>
            {q.data.due_date ? ` · Due ${q.data.due_date}` : ""}
          </p>
        </div>
        <Button asChild size="sm" variant="outline" className="gap-1">
          <Link to="/os/financials">Financials <ExternalLink className="size-3.5" /></Link>
        </Button>
      </div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Notes</label>
        <Textarea value={currentNotes} onChange={(e) => setNotes(e.target.value)} rows={4} />
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(currentNotes)}>Save notes</Button>
      </div>
    </div>
  );
}

function ChangeOrderPaneView({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["workspace", "change_order", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("change_orders")
        .select("id, code, description, status, amount, cost_notes, project_id")
        .eq("id", id)
        .maybeSingle();
      return data;
    },
  });
  const [costNotes, setCostNotes] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (next: string) => {
      const { error } = await supabase.from("change_orders").update({ cost_notes: next }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Change order updated");
      void qc.invalidateQueries({ queryKey: ["workspace", "change_order", id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (q.isPending) return <p className="p-4 text-sm text-muted-foreground">Loading change order…</p>;
  if (!q.data) return <p className="p-4 text-sm text-muted-foreground">Change order not found.</p>;
  const locked = String(q.data.status) === "approved";
  const val = costNotes ?? q.data.cost_notes ?? "";

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{q.data.code}</p>
          <h3 className="font-display text-lg text-foreground">{q.data.description || q.data.code}</h3>
          <p className="text-xs text-muted-foreground">
            {fmtMoney(q.data.amount)} · <span className="capitalize">{String(q.data.status)}</span>
          </p>
        </div>
        {q.data.project_id ? (
          <Button asChild size="sm" variant="outline" className="gap-1">
            <Link to="/os/projects/$id" params={{ id: q.data.project_id }}>Project <ExternalLink className="size-3.5" /></Link>
          </Button>
        ) : null}
      </div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Cost notes</label>
        <Textarea value={val} onChange={(e) => setCostNotes(e.target.value)} disabled={locked} rows={4} />
        {!locked ? <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(val)}>Save notes</Button> : null}
      </div>
    </div>
  );
}

function WorkOrderPaneView({ id }: { id: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["workspace", "work_order", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("work_orders")
        .select("id, work_order_number, title, status, scope_summary, due_date")
        .eq("id", id)
        .maybeSingle();
      return data;
    },
  });
  const [summary, setSummary] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (next: string) => {
      const { error } = await supabase.from("work_orders").update({ scope_summary: next }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Work order saved");
      void qc.invalidateQueries({ queryKey: ["workspace", "work_order", id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (q.isPending) return <p className="p-4 text-sm text-muted-foreground">Loading work order…</p>;
  if (!q.data) return <p className="p-4 text-sm text-muted-foreground">Work order not found.</p>;
  const val = summary ?? q.data.scope_summary ?? "";

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{q.data.work_order_number}</p>
          <h3 className="font-display text-lg text-foreground">{q.data.title}</h3>
          <p className="text-xs text-muted-foreground">
            Status: <span className="capitalize">{String(q.data.status).replace(/_/g, " ")}</span>
            {q.data.due_date ? ` · Due ${q.data.due_date}` : ""}
          </p>
        </div>
        <Button asChild size="sm" variant="outline" className="gap-1">
          <Link to="/os/work-orders">Work Orders <ExternalLink className="size-3.5" /></Link>
        </Button>
      </div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Scope summary</label>
        <Textarea value={val} onChange={(e) => setSummary(e.target.value)} rows={4} />
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate(val)}>Save summary</Button>
      </div>
    </div>
  );
}