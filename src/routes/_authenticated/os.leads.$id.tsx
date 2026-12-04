import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { OsActionButton } from "@/components/os/os-actions";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import {
  labelize,
  money,
  OsCard,
  OsEmpty,
  OsField,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/leads/$id")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Lead — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: LeadDetail,
});

const LEAD_STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFYING",
  "QUALIFIED",
  "UNQUALIFIED",
  "CONVERTED",
  "LOST",
] as const;

function useLead(id: string) {
  return useQuery({
    queryKey: ["os-lead", id],
    queryFn: async () => {
      const [lead, profiles] = await Promise.all([
        supabase.from("leads").select("*").eq("id", id).maybeSingle(),
        supabase
          .from("profiles")
          .select("id, full_name, title")
          .eq("is_active", true)
          .order("full_name"),
      ]);
      if (lead.error) throw lead.error;
      if (profiles.error) throw profiles.error;
      return { lead: lead.data, staff: profiles.data ?? [] };
    },
  });
}

function useLeadThread(id: string, label: string) {
  return useQuery({
    queryKey: ["os-lead-thread", id],
    queryFn: async () => {
      const [activities, tasks, comms] = await Promise.all([
        supabase
          .from("activities")
          .select("id, title, body, activity_type, created_at")
          .eq("related_type", "lead")
          .eq("related_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("tasks")
          .select("id, title, status, due_at, priority, task_type")
          .eq("related_type", "lead")
          .eq("related_id", id)
          .order("due_at"),
        supabase
          .from("communications")
          .select("id, comm_type, direction, subject, body, occurred_at")
          .eq("related_type", "lead")
          .eq("related_id", id)
          .order("occurred_at", { ascending: false }),
      ]);
      for (const result of [activities, tasks, comms]) {
        if (result.error) throw result.error;
      }
      void label;
      return {
        activities: activities.data ?? [],
        tasks: tasks.data ?? [],
        comms: comms.data ?? [],
      };
    },
  });
}

function LeadDetail() {
  const { id } = useParams({ from: "/_authenticated/os/leads/$id" });
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const { data, isLoading, error, refetch } = useLead(id);
  const lead = data?.lead;
  const label = lead ? `${lead.first_name} ${lead.last_name}` : "";
  const { data: thread, error: threadError, refetch: refetchThread } = useLeadThread(id, label);
  const [tab, setTab] = useState("overview");
  const [note, setNote] = useState("");

  const patch = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const { error } = await supabase
        .from("leads")
        .update(values as never)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-lead", id] });
      qc.invalidateQueries({ queryKey: ["os-leads"] });
      qc.invalidateQueries({ queryKey: ["os-lead-thread", id] });
    },
  });

  const logActivity = useMutation({
    mutationFn: async ({ title, body, type }: { title: string; body?: string; type: string }) => {
      const { error } = await supabase.from("activities").insert({
        related_type: "lead",
        related_id: id,
        activity_type: type,
        title,
        body: body ?? null,
        actor_id: session?.userId ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["os-lead-thread", id] }),
  });

  if (isLoading) return <OsEmpty message="Loading lead…" />;
  if (error)
    return (
      <OsCard>
        <p role="alert" className="text-sm text-destructive">
          Could not load this lead: {error.message}
        </p>
        <OsActionButton action="open" className="mt-4" onClick={() => void refetch()}>
          Try again
        </OsActionButton>
      </OsCard>
    );
  if (!lead) return <OsEmpty message="That lead no longer exists." />;

  return (
    <>
      <Link
        to="/os/leads"
        className="mb-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All leads
      </Link>

      <OsPageHeader
        eyebrow={`${lead.lead_code} · ${lead.source ?? "Direct"}`}
        title={`${lead.first_name} ${lead.last_name}`}
        subtitle={[lead.city, lead.state].filter(Boolean).join(", ") || "Location not provided"}
        actions={
          <div className="flex flex-wrap gap-2">
            <OsEditRecordButton table="leads" id={lead.id} />
            <select
              value={lead.status}
              onChange={(e) => patch.mutate({ status: e.target.value })}
              className="h-9 rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-xs uppercase tracking-[0.12em] text-foreground"
            >
              {LEAD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelize(s)}
                </option>
              ))}
            </select>
            <select
              value={lead.assigned_to ?? ""}
              onChange={(e) => patch.mutate({ assigned_to: e.target.value || null })}
              className="h-9 rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-xs text-foreground"
            >
              <option value="">Unassigned</option>
              {(data?.staff ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        <OsPill label={labelize(lead.status)} tone="accent" />
        <OsPill label={`${labelize(lead.priority)} priority`} />
        {(lead.project_types ?? []).map((t: string) => (
          <OsPill key={t} label={labelize(t)} />
        ))}
      </div>

      {patch.error || logActivity.error ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {(patch.error ?? logActivity.error)?.message}
        </p>
      ) : null}

      {threadError ? (
        <OsCard className="mb-4">
          <p role="alert" className="text-sm text-destructive">
            Could not load lead activity: {threadError.message}
          </p>
          <OsActionButton action="open" className="mt-3" onClick={() => void refetchThread()}>
            Try again
          </OsActionButton>
        </OsCard>
      ) : null}

      <OsTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "activity", label: "Activity" },
          { id: "tasks", label: "Tasks" },
          { id: "comms", label: "Communications" },
        ]}
      />

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <OsCard className="lg:col-span-2">
            <OsSectionTitle>Original inquiry</OsSectionTitle>
            <p className="whitespace-pre-line text-sm text-foreground">
              {lead.original_inquiry ?? lead.project_description ?? "No inquiry text captured."}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Original wording is never edited or overwritten.
            </p>

            {lead.ai_summary ? (
              <div className="mt-5 rounded-sm border border-accent/40 bg-[var(--os-surface)] p-4">
                <p className="eyebrow flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5" /> Lead summary
                </p>
                <p className="mt-2 text-sm text-foreground">{lead.ai_summary}</p>
              </div>
            ) : null}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <OsField label="Property address" value={lead.property_address ?? "—"} />
              <OsField
                label="Estimated budget"
                value={lead.estimated_budget ? money(Number(lead.estimated_budget)) : "—"}
              />
              <OsField label="Desired start" value={shortDate(lead.desired_start_date)} />
              <OsField label="Desired completion" value={shortDate(lead.desired_completion_date)} />
              <OsField label="Campaign" value={lead.campaign ?? "—"} />
              <OsField label="Landing page" value={lead.landing_page ?? "—"} />
            </div>
          </OsCard>

          <div className="space-y-4">
            <OsCard>
              <OsSectionTitle>Contact</OsSectionTitle>
              <div className="space-y-3">
                <OsField
                  label="Phone"
                  value={
                    lead.phone ? (
                      <a href={`tel:${lead.phone}`} className="hover:text-accent">
                        {lead.phone}
                      </a>
                    ) : (
                      "—"
                    )
                  }
                />
                <OsField
                  label="Email"
                  value={
                    lead.email ? (
                      <a href={`mailto:${lead.email}`} className="hover:text-accent">
                        {lead.email}
                      </a>
                    ) : (
                      "—"
                    )
                  }
                />
                <OsField label="Last contact" value={shortDate(lead.last_contact_at)} />
                <OsField label="Next action" value={lead.next_action ?? "—"} />
                <OsField label="Next action date" value={shortDate(lead.next_action_at)} />
              </div>
            </OsCard>

            <OsCard>
              <OsSectionTitle>Add a note</OsSectionTitle>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="What happened on this lead?"
                className="w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] p-3 text-sm text-foreground outline-none focus:border-accent"
              />
              <OsActionButton
                action="save"
                disabled={!note.trim() || logActivity.isPending}
                onClick={() => {
                  logActivity.mutate(
                    { title: "Note added", body: note.trim(), type: "NOTE" },
                    { onSuccess: () => setNote("") },
                  );
                  patch.mutate({ last_contact_at: new Date().toISOString() });
                }}
                className="mt-3 w-full"
              >
                Save note
              </OsActionButton>
            </OsCard>
          </div>
        </div>
      ) : null}

      {tab === "activity" ? (
        <OsCard>
          {(thread?.activities ?? []).length === 0 ? (
            <OsEmpty message="Nothing logged on this lead yet." />
          ) : (
            <ul className="space-y-4">
              {(thread?.activities ?? []).map((a) => (
                <li key={a.id} className="border-l-2 border-accent/50 pl-4">
                  <p className="text-sm font-medium text-foreground">{a.title}</p>
                  {a.body ? <p className="text-sm text-muted-foreground">{a.body}</p> : null}
                  <p className="mt-1 text-xs text-muted-foreground">{shortDate(a.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "tasks" ? (
        <OsCard>
          {(thread?.tasks ?? []).length === 0 ? (
            <OsEmpty message="No tasks on this lead." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {(thread?.tasks ?? []).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="text-sm text-foreground">{t.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {labelize(t.task_type)} · due {shortDate(t.due_at)}
                    </p>
                  </div>
                  <OsPill
                    label={labelize(t.status)}
                    tone={t.status === "COMPLETED" ? "good" : "muted"}
                  />
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "comms" ? (
        <OsCard>
          {(thread?.comms ?? []).length === 0 ? (
            <OsEmpty message="No calls, emails or texts logged yet." />
          ) : (
            <ul className="space-y-4">
              {(thread?.comms ?? []).map((c) => (
                <li key={c.id} className="border-l-2 border-[var(--os-border)] pl-4">
                  <div className="flex items-center gap-2">
                    <OsPill label={labelize(c.comm_type)} />
                    <span className="text-xs text-muted-foreground">
                      {shortDate(c.occurred_at)}
                    </span>
                  </div>
                  {c.subject ? (
                    <p className="mt-1 text-sm font-medium text-foreground">{c.subject}</p>
                  ) : null}
                  {c.body ? <p className="text-sm text-muted-foreground">{c.body}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}
    </>
  );
}
