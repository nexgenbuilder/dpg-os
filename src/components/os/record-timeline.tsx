import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { labelize, OsCard, OsEmpty, OsPill, shortDate } from "@/components/os/os-ui";

type Item = { id: string; at: string; kind: string; title: string; body: string | null; who: string | null };

/** One combined history (communications, activity, tasks) for a customer or a project. Read-only. */
export function RecordTimeline({ projectId, contactId }: { projectId?: string; contactId?: string }) {
  const [filter, setFilter] = useState("all");
  const { data, isLoading, error } = useQuery({
    queryKey: ["record-timeline", projectId ?? null, contactId ?? null],
    queryFn: async () => {
      const relatedIds: string[] = [];
      if (projectId) relatedIds.push(projectId);
      if (contactId) {
        const [opps, projs] = await Promise.all([
          supabase.from("opportunities").select("id").eq("contact_id", contactId),
          supabase.from("projects").select("id").eq("contact_id", contactId),
        ]);
        relatedIds.push(contactId, ...(opps.data ?? []).map((o) => o.id), ...(projs.data ?? []).map((p) => p.id));
      }
      const commQ = supabase.from("communications").select("id, occurred_at, comm_type, subject, body, actor_id").order("occurred_at", { ascending: false }).limit(200);
      const [comms, acts, tasks, staff] = await Promise.all([
        contactId
          ? commQ.or(`contact_id.eq.${contactId},related_id.in.(${relatedIds.join(",")})`)
          : commQ.eq("related_id", projectId!),
        supabase.from("activities").select("id, created_at, activity_type, title, body, actor_id").in("related_id", relatedIds).order("created_at", { ascending: false }).limit(200),
        supabase.from("tasks").select("id, created_at, title, status, assigned_to, related_id").in("related_id", relatedIds).limit(100),
        supabase.from("profiles").select("id, full_name"),
      ]);
      for (const r of [comms, acts]) if (r.error) throw r.error;
      const name = new Map((staff.data ?? []).map((s) => [s.id, s.full_name]));
      const items: Item[] = [
        ...(comms.data ?? []).map((c) => ({ id: `c${c.id}`, at: c.occurred_at, kind: labelize(c.comm_type), title: c.subject ?? labelize(c.comm_type), body: c.body, who: name.get(c.actor_id ?? "") ?? null })),
        ...(acts.data ?? []).map((a) => ({ id: `a${a.id}`, at: a.created_at, kind: "Activity", title: a.title, body: a.body, who: name.get(a.actor_id ?? "") ?? null })),
        ...(tasks.data ?? []).map((t) => ({ id: `t${t.id}`, at: t.created_at, kind: "Task", title: t.title, body: labelize(t.status), who: name.get(t.assigned_to ?? "") ?? null })),
      ];
      return items.sort((a, b) => b.at.localeCompare(a.at));
    },
  });
  const kinds = Array.from(new Set((data ?? []).map((i) => i.kind)));
  const shown = (data ?? []).filter((i) => filter === "all" || i.kind === filter);

  return (
    <OsCard>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {["all", ...kinds].map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
            className={`rounded-full border px-3 py-1 text-xs ${filter === k ? "border-accent bg-accent text-accent-foreground" : "border-[var(--os-border)] text-muted-foreground"}`}>
            {k === "all" ? "Everything" : k}
          </button>
        ))}
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading history…</p> : null}
      {error ? <p role="alert" className="text-sm text-destructive">{(error as Error).message}</p> : null}
      {!isLoading && shown.length === 0 ? <OsEmpty message="Nothing recorded yet." /> : null}
      <ul className="space-y-4">
        {shown.map((i) => (
          <li key={i.id} className="border-l-2 border-[var(--os-border)] pl-4">
            <div className="flex flex-wrap items-center gap-2">
              <OsPill label={i.kind} />
              <span className="text-xs text-muted-foreground">{shortDate(i.at)}{i.who ? ` · ${i.who}` : ""}</span>
            </div>
            <p className="mt-1 text-sm font-medium text-foreground">{i.title}</p>
            {i.body ? <p className="text-sm text-muted-foreground">{i.body}</p> : null}
          </li>
        ))}
      </ul>
    </OsCard>
  );
}
