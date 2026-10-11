import { useQuery } from "@tanstack/react-query";

import { OsCard, OsSectionTitle } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";

/** Read-only usage summary from logged DPG Intelligence requests (last 30 days). */
export function AiUsageCard() {
  const { data, error } = useQuery({
    queryKey: ["ai-usage-30d"],
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("ai_usage_events")
        .select("status, input_tokens, output_tokens, model, error, created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });
  const rows = data ?? [];
  const ok = rows.filter((r) => r.status === "ok").length;
  const failed = rows.filter((r) => r.status === "error");
  const tokens = rows.reduce((n, r) => n + r.input_tokens + r.output_tokens, 0);
  return (
    <OsCard>
      <OsSectionTitle>DPG Intelligence usage</OsSectionTitle>
      <p className="mb-3 text-xs text-muted-foreground">
        Billed to Lovable workspace AI credits. Counts come from logged requests; exact charges appear in your workspace billing.
      </p>
      {error ? <p className="text-sm text-destructive">{(error as Error).message}</p> : null}
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div><dt className="text-xs text-muted-foreground">Answers (30 days)</dt><dd className="text-lg text-foreground tabular-nums">{ok}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Failed</dt><dd className="text-lg text-foreground tabular-nums">{failed.length}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Tokens</dt><dd className="text-lg text-foreground tabular-nums">{tokens.toLocaleString()}</dd></div>
      </dl>
      {failed.length ? (
        <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
          {failed.slice(0, 5).map((r, i) => (
            <li key={i}>{new Date(r.created_at).toLocaleString()} · {r.error ?? "error"}</li>
          ))}
        </ul>
      ) : null}
    </OsCard>
  );
}
