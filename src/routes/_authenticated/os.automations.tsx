import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { OsCard, OsPageHeader, OsPill, shortDate } from "@/components/os/os-ui";
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";

export const Route = createFileRoute("/_authenticated/os/automations")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Automation Center · DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: AutomationCenter,
});

const LIBRARY = [
  { trigger: "lead.created", name: "New lead intake & assignment", purpose: "Checks for duplicates, assigns a rep, notifies them and creates a follow-up task." },
  { trigger: "lead.uncontacted", name: "Lead response reminder", purpose: "Nudges the rep if a lead isn't contacted in time, then escalates." },
  { trigger: "proposal.sent", name: "Proposal follow-up", purpose: "After a wait, drafts a follow-up task if the customer hasn't replied." },
  { trigger: "appointment.scheduled", name: "Site visit reminders", purpose: "Reminds the rep and drafts a customer confirmation." },
  { trigger: "project.milestone_completed", name: "Milestone updates", purpose: "Drafts a customer progress update for review before sending." },
  { trigger: "project.awarded", name: "Material procurement tasks", purpose: "Creates a purchasing checklist. Never buys or changes budgets." },
  { trigger: "project.budget_exception", name: "Budget exception alerts", purpose: "Alerts owner/PM when a project crosses a cost threshold." },
  { trigger: "schedule.daily", name: "Executive daily briefing", purpose: "Morning summary of leads, proposals, projects and overdue invoices." },
  { trigger: "media.uploaded", name: "Media processing", purpose: "Checks new uploads, suggests tags and links them to the project." },
  { trigger: "project.completed", name: "Completed project follow-up", purpose: "Creates a thank-you and review-request task, respecting consent." },
];

function AutomationCenter() {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const isAdmin = Boolean(session?.isAdmin);
  const { data, isLoading, error } = useQuery({
    queryKey: ["automation-center"],
    queryFn: async () => {
      const [settings, autos, runs] = await Promise.all([
        supabase.from("automation_settings").select("*").maybeSingle(),
        supabase.from("automations").select("id, name, trigger_event, status, last_run_at, run_count"),
        supabase.from("automation_runs").select("id, automation_id, status, detail, created_at").order("created_at", { ascending: false }).limit(50),
      ]);
      for (const r of [settings, autos, runs]) if (r.error) throw r.error;
      return { settings: settings.data, autos: autos.data ?? [], runs: runs.data ?? [] };
    },
  });
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(data?.settings?.n8n_base_url ?? ""), [data?.settings?.n8n_base_url]);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["automation-center"] });

  const saveSettings = useMutation({
    mutationFn: async (patch: { n8n_base_url?: string | null; outbound_enabled?: boolean; live_voice_enabled?: boolean }) => {
      if (patch.n8n_base_url && !/^https:\/\/[^\s]+$/.test(patch.n8n_base_url)) throw new Error("Use a full https:// address.");
      const { error: e } = await supabase.from("automation_settings").upsert({ id: true, ...patch, updated_by: session?.userId ?? null, updated_at: new Date().toISOString() });
      if (e) throw e;
    },
    onSuccess: refresh,
  });
  const toggle = useMutation({
    mutationFn: async (t: (typeof LIBRARY)[number]) => {
      const row = data?.autos.find((a) => a.trigger_event === t.trigger);
      const next = row?.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
      const { error: e } = row
        ? await supabase.from("automations").update({ status: next }).eq("id", row.id)
        : await supabase.from("automations").insert({ name: t.name, trigger_event: t.trigger, description: t.purpose, status: "ACTIVE", created_by: session?.userId ?? null });
      if (e) throw e;
    },
    onSuccess: refresh,
  });

  const connected = Boolean(data?.settings?.n8n_base_url);
  const sending = connected && Boolean(data?.settings?.outbound_enabled);
  const runsFor = (id?: string) => (data?.runs ?? []).filter((r) => r.automation_id === id);
  const failed = (data?.runs ?? []).filter((r) => /fail|error/i.test(r.status));
  const err = saveSettings.error ?? toggle.error ?? error;

  return (
    <div className="space-y-5">
      <OsPageHeader
        eyebrow="Admin"
        title="Automation Center"
        subtitle="Choose which automations should run, and see what really ran. Nothing runs until n8n is connected and sending is turned on."
      />
      {err ? <p role="alert" className="text-sm text-destructive">{(err as Error).message}</p> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <OsCard>
          <p className="text-xs text-muted-foreground">n8n connection</p>
          <p className="mt-1 text-lg font-semibold text-foreground">{connected ? "Address saved" : "Not connected"}</p>
          <p className="text-xs text-muted-foreground">Signing secret: requested when you connect</p>
        </OsCard>
        <OsCard>
          <p className="text-xs text-muted-foreground">Sending to n8n</p>
          <p className="mt-1 text-lg font-semibold text-foreground">{sending ? "On" : "Off"}</p>
          <p className="text-xs text-muted-foreground">Master switch for all automations</p>
        </OsCard>
        <OsCard>
          <p className="text-xs text-muted-foreground">Recent runs / failures</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{data?.runs.length ?? 0} / {failed.length}</p>
          <p className="text-xs text-muted-foreground">Only real recorded runs are counted</p>
        </OsCard>
      </div>

      {isAdmin ? (
        <OsCard>
          <h2 className="mb-3 text-sm font-semibold text-foreground">Connection</h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-64 flex-1 text-xs text-muted-foreground">
              n8n webhook address
              <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-team.app.n8n.cloud/webhook/dpg"
                className="mt-1 h-10 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground" />
            </label>
            <button type="button" onClick={() => saveSettings.mutate({ n8n_base_url: url.trim() || null })}
              className="h-10 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground">Save</button>
          </div>
          <div className="mt-4 space-y-3">
            <Switch label="Send events to n8n" hint={connected ? "Turn on when your workflows are imported and tested." : "Save an n8n address first."}
              on={Boolean(data?.settings?.outbound_enabled)} disabled={!connected}
              onChange={(v) => saveSettings.mutate({ outbound_enabled: v })} />
            <Switch label="Live voice conversations" hint="Turn off to stop paid live-voice sessions for everyone."
              on={data?.settings?.live_voice_enabled ?? true}
              onChange={(v) => saveSettings.mutate({ live_voice_enabled: v })} />
          </div>
        </OsCard>
      ) : null}

      <OsCard className="p-0">
        <h2 className="border-b border-[var(--os-border)] px-4 py-3 text-sm font-semibold text-foreground">Automation library</h2>
        {isLoading ? <p className="p-4 text-sm text-muted-foreground">Loading…</p> : null}
        <ul className="divide-y divide-[var(--os-border)]">
          {LIBRARY.map((t) => {
            const row = data?.autos.find((a) => a.trigger_event === t.trigger);
            const enabled = row?.status === "ACTIVE";
            const last = runsFor(row?.id)[0];
            const status = !enabled ? "Off" : sending ? "Active" : "Ready — waiting for n8n";
            return (
              <li key={t.trigger} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{t.name}</p>
                  <p className="text-xs text-muted-foreground">{t.purpose}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Trigger: <code>{t.trigger}</code> · {last ? `Last run ${shortDate(last.created_at)} (${last.status})` : "Never run"}
                  </p>
                </div>
                <OsPill label={status} tone={status === "Active" ? "good" : "muted"} />
                {isAdmin ? (
                  <button type="button" role="switch" aria-checked={enabled} aria-label={`Turn ${t.name} ${enabled ? "off" : "on"}`}
                    disabled={toggle.isPending} onClick={() => toggle.mutate(t)}
                    className={`relative h-6 w-11 rounded-full transition-colors ${enabled ? "bg-accent" : "bg-[var(--os-border)]"}`}>
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background transition-all ${enabled ? "left-5" : "left-0.5"}`} />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </OsCard>

      <OsCard className="p-0">
        <h2 className="border-b border-[var(--os-border)] px-4 py-3 text-sm font-semibold text-foreground">Run history</h2>
        {data && data.runs.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No automation has run yet.</p> : null}
        <ul className="divide-y divide-[var(--os-border)]">
          {(data?.runs ?? []).map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="flex-1 truncate text-foreground">{data?.autos.find((a) => a.id === r.automation_id)?.name ?? "Automation"} — {r.detail}</span>
              <OsPill label={r.status.toLowerCase()} tone={/fail|error/i.test(r.status) ? "muted" : "good"} />
              <span className="text-xs text-muted-foreground">{shortDate(r.created_at)}</span>
            </li>
          ))}
        </ul>
      </OsCard>
    </div>
  );
}

function Switch({ label, hint, on, disabled, onChange }: { label: string; hint: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${on ? "bg-accent" : "bg-[var(--os-border)]"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background transition-all ${on ? "left-5" : "left-0.5"}`} />
      </button>
    </div>
  );
}
