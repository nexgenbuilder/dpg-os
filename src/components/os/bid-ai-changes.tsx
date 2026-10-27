import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";

import { OsCard } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { changeKind, type FieldChange } from "@/lib/estimating/bid-changes";

export type AiChange = {
  id: string;
  at: string;
  scopeId: string;
  kind: string;
  name: string;
  reason: string;
  basis: string;
  changes: FieldChange[];
};

/** Approved Ask DPG scope changes for one version, read from the saved action log. */
export function useBidAiChanges(versionId: string | undefined) {
  return useQuery({
    queryKey: ["bid-ai-changes", versionId],
    enabled: Boolean(versionId),
    refetchInterval: 15_000,
    queryFn: async (): Promise<AiChange[]> => {
      const { data, error } = await supabase
        .from("ai_actions")
        .select("id, created_at, payload, status")
        .eq("action_type", "change_draft_scope")
        .eq("status", "EXECUTED")
        .filter("payload->>version_id", "eq", versionId!)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []).map((r) => {
        const p = (r.payload ?? {}) as Record<string, unknown>;
        return {
          id: r.id,
          at: r.created_at,
          scopeId: String(p["scope_id"] ?? ""),
          kind: changeKind(String(p["action"] ?? "")),
          name: String(p["name"] ?? ""),
          reason: String(p["reason"] ?? ""),
          basis: String(p["basis"] ?? ""),
          changes: Array.isArray(p["changes"]) ? (p["changes"] as FieldChange[]) : [],
        };
      });
    },
  });
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString();
};

export function BidAiChangesCard({ changes, scopeNames }: { changes: AiChange[]; scopeNames: Map<string, string> }) {
  if (!changes.length) return null;
  const latest = changes[0]!;
  const fresh = Date.now() - new Date(latest.at).getTime() < 120_000;
  return (
    <OsCard className="mb-5 border-accent/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><Sparkles className="size-4 text-accent" /> Recent AI changes</p>
        <p role="status" className={`text-xs ${fresh ? "text-accent" : "text-muted-foreground"}`}>
          {fresh ? "Updated by Ask DPG just now — totals recalculated" : `Last change ${ago(latest.at)}`}
        </p>
      </div>
      <ul className="mt-3 space-y-2">
        {changes.slice(0, 5).map((c) => (
          <li key={c.id} className="rounded-lg border border-[var(--os-border)] p-2 text-xs">
            <p className="text-foreground">
              <strong>{c.kind}</strong> · {scopeNames.get(c.scopeId) ?? c.name ?? "Scope"} <span className="text-muted-foreground">· {ago(c.at)}{c.basis ? ` · ${c.basis.toLowerCase()}` : ""}</span>
            </p>
            {c.changes.map((f) => (
              <p key={f.field} className="mt-0.5 text-muted-foreground">{f.field}: <span className="line-through">{f.before}</span> → <span className="text-foreground">{f.after}</span></p>
            ))}
            {c.reason ? <p className="mt-0.5 text-muted-foreground">Why: {c.reason}</p> : null}
          </li>
        ))}
      </ul>
    </OsCard>
  );
}
