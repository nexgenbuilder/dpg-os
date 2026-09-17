import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Sparkles } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import {
  labelize,
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/communications")({
  head: () => ({ meta: [{ title: "Communications — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: CommunicationsPage,
});

const COMM_TYPES = ["CALL", "EMAIL", "SMS", "NOTE", "MEETING"] as const;

const DRAFT_TEMPLATES: Record<string, string> = {
  Introduction:
    "Hi {name} — Dave asked me to reach out about your outdoor living project. I'd like to schedule a short site visit so we can walk the property and talk through scope, materials and timeline.",
  "Follow-up":
    "Hi {name} — checking in on the project we discussed. Let me know if any questions came up and I can put together next steps.",
  "Proposal follow-up":
    "Hi {name} — wanted to make sure the proposal came through clearly. Happy to walk through the scope line by line or adjust materials to fit the budget.",
  "Appointment confirmation":
    "Hi {name} — confirming our visit. We'll walk the property, take measurements and review design direction. It usually takes about 45 minutes.",
  "Payment reminder":
    "Hi {name} — a friendly reminder that the current invoice is now due. Let me know if you'd like a copy resent or need a different payment method.",
  "Project update":
    "Hi {name} — quick update on your project: work is progressing on schedule and the next milestone is coming up. I'll send photos as the phase wraps.",
  "Relationship follow-up":
    "Hi {name} — it's been a while since we last connected. Would you like to catch up on upcoming projects where we could work together?",
};

function useCommunications() {
  return useQuery({
    queryKey: ["os-communications"],
    queryFn: async () => {
      const [comms, staff] = await Promise.all([
        supabase.from("communications").select("*").order("occurred_at", { ascending: false }).limit(100),
        supabase.from("profiles").select("id, full_name").order("full_name"),
      ]);
      return { comms: comms.data ?? [], staff: staff.data ?? [] };
    },
  });
}

function CommunicationsPage() {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const { data, isLoading } = useCommunications();
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState({
    comm_type: "CALL",
    direction: "OUTBOUND",
    subject: "",
    body: "",
    related_label: "",
  });
  const [template, setTemplate] = useState("");

  const comms = data?.comms ?? [];
  const staff = data?.staff ?? [];
  const actorOf = (id: string | null) => staff.find((s) => s.id === id)?.full_name ?? "DPG";

  const list = filter === "all" ? comms : comms.filter((c) => c.comm_type === filter);

  const log = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("communications").insert({
        comm_type: form.comm_type,
        direction: form.comm_type === "NOTE" || form.comm_type === "MEETING" ? "INTERNAL" : form.direction,
        subject: form.subject.trim() || null,
        body: form.body.trim() || null,
        related_label: form.related_label.trim() || null,
        status: "LOGGED",
        actor_id: session?.userId ?? null,
        occurred_at: new Date().toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["os-communications"] });
      setForm({ comm_type: "CALL", direction: "OUTBOUND", subject: "", body: "", related_label: "" });
      setTemplate("");
    },
  });

  const input =
    "h-9 w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-sm text-foreground outline-none focus:border-accent";

  return (
    <>
      <OsPageHeader
        eyebrow="Work"
        title="Communications"
        subtitle="Calls, emails, texts and internal notes, kept on the record they belong to."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <OsCard>
            <OsSectionTitle>Log a communication</OsSectionTitle>
            <div className="space-y-3">
              <select
                className={input}
                value={form.comm_type}
                onChange={(e) => setForm({ ...form, comm_type: e.target.value })}
              >
                {COMM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {labelize(t)}
                  </option>
                ))}
              </select>
              <select
                className={input}
                value={form.direction}
                onChange={(e) => setForm({ ...form, direction: e.target.value })}
                disabled={form.comm_type === "NOTE" || form.comm_type === "MEETING"}
              >
                <option value="OUTBOUND">Outbound</option>
                <option value="INBOUND">Inbound</option>
                <option value="INTERNAL">Internal</option>
              </select>
              <input
                className={input}
                placeholder="Related record (e.g. Smith Residence)"
                value={form.related_label}
                onChange={(e) => setForm({ ...form, related_label: e.target.value })}
              />
              <input
                className={input}
                placeholder="Subject"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
              <textarea
                rows={5}
                className="w-full rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] p-3 text-sm text-foreground outline-none focus:border-accent"
                placeholder="What was said?"
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
            </div>
            <button
              disabled={(!form.subject.trim() && !form.body.trim()) || log.isPending}
              onClick={() => log.mutate()}
              className="mt-4 w-full rounded-sm bg-accent py-2 text-xs font-bold uppercase tracking-[0.14em] text-accent-foreground disabled:opacity-40"
            >
              Save to timeline
            </button>
          </OsCard>

          <OsCard>
            <OsSectionTitle>
              <span className="inline-flex items-center gap-2 text-accent">
                <Sparkles className="h-3.5 w-3.5" /> Draft with AI
              </span>
            </OsSectionTitle>
            <select
              className={input}
              value={template}
              onChange={(e) => {
                setTemplate(e.target.value);
                const text = DRAFT_TEMPLATES[e.target.value];
                if (text) setForm((f) => ({ ...f, subject: f.subject || e.target.value, body: text }));
              }}
            >
              <option value="">Choose a draft type…</option>
              {Object.keys(DRAFT_TEMPLATES).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
              <option value="Custom">Custom</option>
            </select>
            <p className="mt-3 text-xs text-muted-foreground">
              Drafts are written for you to review and edit before anything is sent. A live AI provider and the email
              and text providers are connected separately — until then, nothing leaves DPG OS and messages are logged
              only.
            </p>
          </OsCard>
        </div>

        <div className="lg:col-span-2">
          <OsFilterBar
            active={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: "All", count: comms.length },
              ...COMM_TYPES.map((t) => ({
                id: t,
                label: labelize(t),
                count: comms.filter((c) => c.comm_type === t).length,
              })),
            ]}
          />
          <OsCard>
            {isLoading ? (
              <OsEmpty message="Loading the timeline…" />
            ) : list.length === 0 ? (
              <OsEmpty message="Nothing logged in this view yet." />
            ) : (
              <ul className="space-y-4">
                {list.map((c) => (
                  <li key={c.id} className="border-l-2 border-[var(--os-border)] pl-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <OsPill label={labelize(c.comm_type)} tone="accent" />
                      <OsPill label={labelize(c.direction)} />
                      <span className="text-xs text-muted-foreground">
                        {shortDate(c.occurred_at)} · {actorOf(c.actor_id)}
                      </span>
                    </div>
                    {c.subject ? <p className="mt-1.5 text-sm font-medium text-foreground">{c.subject}</p> : null}
                    {c.body ? <p className="text-sm text-muted-foreground">{c.body}</p> : null}
                    {c.related_label ? (
                      <p className="mt-1 text-xs text-accent">{c.related_label}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </OsCard>
        </div>
      </div>
    </>
  );
}
