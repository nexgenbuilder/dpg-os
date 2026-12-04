import { useQuery } from "@tanstack/react-query";
import { FolderOpen, Maximize2, Minimize2, Search, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  WORKSPACE_KIND_LABELS,
  workspaceRecordKey,
  type WorkspaceRecordRef,
} from "@/lib/assistant/workspace";
import { cn } from "@/lib/utils";

import { WorkspaceRecordView } from "./workspace-record-view";

export function WorkspacePane({
  active,
  tabs,
  expanded,
  onSelect,
  onCloseTab,
  onClosePane,
  onToggleExpand,
  className,
}: {
  active: WorkspaceRecordRef | null;
  tabs: WorkspaceRecordRef[];
  expanded: boolean;
  onSelect: (ref: WorkspaceRecordRef) => void;
  onCloseTab: (ref: WorkspaceRecordRef) => void;
  onClosePane: () => void;
  onToggleExpand: () => void;
  className?: string;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");

  const search = useQuery({
    queryKey: ["workspace", "picker", query],
    enabled: pickerOpen,
    queryFn: async () => {
      const q = query.trim().toLowerCase();
      const [est, inv, co, wo] = await Promise.all([
        supabase.from("estimates").select("id, name, estimate_code").eq("is_archived", false).order("updated_at", { ascending: false }).limit(8),
        supabase.from("invoices").select("id, invoice_number, milestone").order("issue_date", { ascending: false }).limit(8),
        supabase.from("change_orders").select("id, code, description").order("created_at", { ascending: false }).limit(8),
        supabase.from("work_orders").select("id, work_order_number, title").order("updated_at", { ascending: false }).limit(8),
      ]);
      const items: WorkspaceRecordRef[] = [
        ...(est.data ?? []).map((r) => ({ kind: "estimate" as const, id: r.id, label: `${r.estimate_code} · ${r.name}` })),
        ...(inv.data ?? []).map((r) => ({ kind: "invoice" as const, id: r.id, label: `${r.invoice_number}${r.milestone ? ` · ${r.milestone}` : ""}` })),
        ...(co.data ?? []).map((r) => ({ kind: "change_order" as const, id: r.id, label: `${r.code}${r.description ? ` · ${r.description.slice(0, 45)}` : ""}` })),
        ...(wo.data ?? []).map((r) => ({ kind: "work_order" as const, id: r.id, label: `${r.work_order_number} · ${r.title}` })),
      ];
      return q ? items.filter((i) => (i.label ?? "").toLowerCase().includes(q) || i.kind.includes(q)) : items;
    },
  });

  return (
    <section
      aria-label="Workspace"
      className={cn(
        "os-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--os-border)] bg-[var(--os-card)]",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 border-b border-[var(--os-border)] px-3 py-2">
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setPickerOpen((v) => !v)}>
          <FolderOpen className="size-3.5" /> Open…
        </Button>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const key = workspaceRecordKey(tab);
            const isCurrent = active && workspaceRecordKey(active) === key;
            return (
              <div
                key={key}
                className={cn(
                  "flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs",
                  isCurrent ? "border-[var(--os-accent)] bg-[var(--os-surface)] text-foreground" : "border-transparent text-muted-foreground hover:bg-[var(--os-surface)]",
                )}
              >
                <button type="button" className="max-w-[10rem] truncate" onClick={() => onSelect(tab)}>
                  {tab.label ?? WORKSPACE_KIND_LABELS[tab.kind]}
                </button>
                <button type="button" aria-label="Close tab" onClick={() => onCloseTab(tab)} className="text-muted-foreground hover:text-foreground">
                  <X className="size-3" />
                </button>
              </div>
            );
          })}
        </div>
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" aria-label={expanded ? "Restore split" : "Expand workspace"} onClick={onToggleExpand}>
          {expanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
        </Button>
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" aria-label="Close workspace" onClick={onClosePane}>
          <X className="size-3.5" />
        </Button>
      </div>

      {pickerOpen ? (
        <div className="border-b border-[var(--os-border)] bg-[var(--os-surface)] p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search bids, invoices, change orders, work orders…"
              className="h-8 pl-8 text-xs"
              autoFocus
            />
          </div>
          <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
            {search.isPending ? (
              <p className="py-2 text-xs text-muted-foreground">Searching…</p>
            ) : (search.data ?? []).length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground">No matching records.</p>
            ) : (
              (search.data ?? []).map((item) => (
                <button
                  key={workspaceRecordKey(item)}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    setPickerOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-[var(--os-card)]"
                >
                  <span className="truncate font-medium text-foreground">{item.label}</span>
                  <span className="ml-2 shrink-0 text-[10px] uppercase tracking-wider text-muted-foreground">
                    {WORKSPACE_KIND_LABELS[item.kind]}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {active ? (
          <WorkspaceRecordView record={active} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <FolderOpen className="size-7 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">No record open</p>
            <p className="max-w-xs text-xs text-muted-foreground">
              Click Open… above, or ask DPG to pull up a bid, invoice, change order or work order.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}