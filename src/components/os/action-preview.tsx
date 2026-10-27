import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { BASIS_LABELS, basisOf, scopeChangePreview, type ScopeChangeArgs } from "@/lib/estimating/bid-changes";

/** Before → after preview on an approval card, read from the saved record. */
export function ActionPreview({ tool, input }: { tool: string; input: unknown }) {
  if (!input || typeof input !== "object") return null;
  if (tool === "add_cost_line") {
    const a = input as { description?: string; quantity?: number; unit_code?: string; line_type?: string; rate_id?: string; reason?: string; basis?: string; basis_source?: string };
    return (
      <div className="mt-2 space-y-1 rounded-md border border-[var(--os-border)] bg-background/60 p-2 text-xs">
        <p className="font-medium text-foreground">Adds line · {a.description}</p>
        <p className="text-muted-foreground">{a.line_type} · {a.quantity} {a.unit_code}</p>
        <p>{a.rate_id ? "Price: the saved vendor price-list rate" : "Price: left blank for you to set"}</p>
        {a.reason ? <p>Why: {a.reason}</p> : null}
        <p>Basis: {BASIS_LABELS[basisOf(a.basis)]}{a.basis_source ? ` — ${a.basis_source}` : ""}</p>
        <p className="text-muted-foreground">An expired or replaced quote is saved as Estimated, never Verified.</p>
      </div>
    );
  }
  if (tool !== "change_draft_scope") return null;
  return <ScopePreview args={input as ScopeChangeArgs & { scope_id?: string; reason?: string; basis?: string; basis_source?: string }} />;
}

function ScopePreview({ args }: { args: ScopeChangeArgs & { scope_id?: string; reason?: string; basis?: string; basis_source?: string } }) {
  const id = args.scope_id && /^[0-9a-f-]{36}$/i.test(args.scope_id) ? args.scope_id : null;
  const { data: scope, isPending } = useQuery({
    queryKey: ["action-preview-scope", id],
    enabled: Boolean(id) && args.action !== "add",
    queryFn: async () => {
      const { data } = await supabase
        .from("estimate_scopes")
        .select("name, quantity, unit_code, commercial_class, customer_description")
        .eq("id", id!)
        .maybeSingle();
      return data;
    },
  });
  const rows = scopeChangePreview(scope ?? null, args);
  const basis = basisOf(args.basis);
  return (
    <div className="mt-2 space-y-1.5 rounded-md border border-[var(--os-border)] bg-background/60 p-2 text-xs">
      <p className="font-medium text-foreground">
        {args.action === "add" ? "Adds" : args.action === "remove" ? "Excludes" : "Changes"}
        {scope?.name ? ` · ${scope.name}` : args.name ? ` · ${args.name}` : ""}
      </p>
      {args.action !== "add" && isPending ? <p className="text-muted-foreground">Loading current values…</p> : null}
      {args.action !== "add" && !isPending && !scope ? <p className="text-destructive">That scope could not be found — approving will be refused.</p> : null}
      {rows.map((r) => (
        <p key={r.field} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2">
          <span className="text-muted-foreground">{r.field}</span>
          <span className="break-words"><span className="text-muted-foreground line-through">{r.before}</span> → <strong className="text-foreground">{r.after}</strong></span>
        </p>
      ))}
      {args.reason ? <p><span className="text-muted-foreground">Why: </span>{args.reason}</p> : null}
      <p>
        <span className="text-muted-foreground">Basis: </span>
        <span className={basis === "VERIFIED" ? "text-accent" : ""}>{BASIS_LABELS[basis]}</span>
        {args.basis_source ? <span className="text-muted-foreground"> · {args.basis_source}</span> : null}
      </p>
      <p className="text-muted-foreground">Totals are recalculated by DPG's pricing engine after approval.</p>
    </div>
  );
}
