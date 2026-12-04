import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { CommunicationComposer, MESSAGE_TEMPLATES } from "@/components/os/communication-composer";
import { OsActionButton } from "@/components/os/os-actions";
import { OsButton, OsInput, OsSelect, OsTextarea } from "@/components/os/os-form";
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
import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";

export const Route = createFileRoute("/_authenticated/os/communications")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Communications — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: CommunicationsPage,
});

const COMM_TYPES = ["CALL", "EMAIL", "SMS", "NOTE", "MEETING"] as const;
type Relation = {
  key: string;
  type: string;
  id: string;
  label: string;
  contactId: string | null;
  email: string | null;
  name: string | null;
};

function useCommunications() {
  return useQuery({
    queryKey: ["os-communications"],
    queryFn: async () => {
      const [comms, staff, contacts, leads, opportunities, projects, mentions] = await Promise.all([
        supabase
          .from("communications")
          .select("*")
          .order("occurred_at", { ascending: false })
          .limit(200),
        supabase.from("profiles").select("id, full_name").order("full_name"),
        supabase
          .from("contacts")
          .select("id, first_name, last_name, email")
          .order("last_name")
          .limit(200),
        supabase
          .from("leads")
          .select("id, first_name, last_name, email, relationship_contact_id, lead_code")
          .eq("archived", false)
          .limit(200),
        supabase.from("opportunities").select("id, name, opportunity_code, contact_id").limit(200),
        supabase.from("projects").select("id, name, project_code, contact_id").limit(200),
        supabase.from("communication_mentions").select("communication_id, mentioned_user_id"),
      ]);
      for (const result of [comms, staff, contacts, leads, opportunities, projects])
        if (result.error) throw result.error;
      const contactMap = new Map((contacts.data ?? []).map((item) => [item.id, item]));
      const contactMeta = (contactId: string | null) => {
        const contact = contactId ? contactMap.get(contactId) : undefined;
        return {
          contactId,
          email: contact?.email ?? null,
          name: contact ? `${contact.first_name} ${contact.last_name}` : null,
        };
      };
      const relations: Relation[] = [
        ...(contacts.data ?? []).map((item) => ({
          key: `contact:${item.id}`,
          type: "contact",
          id: item.id,
          label: `${item.first_name} ${item.last_name}`,
          contactId: item.id,
          email: item.email,
          name: `${item.first_name} ${item.last_name}`,
        })),
        ...(leads.data ?? []).map((item) => ({
          key: `lead:${item.id}`,
          type: "lead",
          id: item.id,
          label: `${item.lead_code} · ${item.first_name} ${item.last_name}`,
          ...contactMeta(item.relationship_contact_id),
          email: item.email ?? contactMeta(item.relationship_contact_id).email,
        })),
        ...(opportunities.data ?? []).map((item) => ({
          key: `opportunity:${item.id}`,
          type: "opportunity",
          id: item.id,
          label: `${item.opportunity_code} · ${item.name}`,
          ...contactMeta(item.contact_id),
        })),
        ...(projects.data ?? []).map((item) => ({
          key: `project:${item.id}`,
          type: "project",
          id: item.id,
          label: `${item.project_code} · ${item.name}`,
          ...contactMeta(item.contact_id),
        })),
      ];
      return { comms: comms.data ?? [], staff: staff.data ?? [], relations, mentions: mentions.data ?? [] };
    },
  });
}

function CommunicationsPage() {
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const { data, isLoading, error, refetch } = useCommunications();
  const [typeFilter, setTypeFilter] = useState("all");
  const [direction, setDirection] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<NonNullable<typeof data>["comms"][number] | null>(null);
  const [composerRelation, setComposerRelation] = useState<Relation | null>(null);
  const [form, setForm] = useState({
    comm_type: "CALL",
    direction: "OUTBOUND",
    subject: "",
    body: "",
    relationKey: "",
  });
  const [tagged, setTagged] = useState<string[]>([]);

  const relation = data?.relations.find((item) => item.key === form.relationKey);
  const list = useMemo(
    () =>
      (data?.comms ?? []).filter((item) => {
        const query = search.trim().toLowerCase();
        const mine = (data?.mentions ?? []).some(
          (m) => m.communication_id === item.id && m.mentioned_user_id === session?.userId,
        );
        return (
          (typeFilter === "all" || item.comm_type === typeFilter || (typeFilter === "mentions" && mine)) &&
          (direction === "all" || item.direction === direction) &&
          (!query ||
            [item.subject, item.body, item.related_label, item.status].some((value) =>
              value?.toLowerCase().includes(query),
            ))
        );
      }),
    [data, typeFilter, direction, search, session?.userId],
  );

  const log = useMutation({
    mutationFn: async () => {
      if (!form.subject.trim() && !form.body.trim())
        throw new Error("Add a subject or note before saving.");
      const internal = form.comm_type === "NOTE" || form.comm_type === "MEETING";
      const { data: saved, error: insertError } = await supabase.from("communications").insert({
        comm_type: form.comm_type,
        direction: internal ? "INTERNAL" : form.direction,
        subject: form.subject.trim() || null,
        body: form.body.trim() || null,
        related_type: relation?.type ?? null,
        related_id: relation?.id ?? null,
        related_label: relation?.label ?? null,
        contact_id: relation?.contactId ?? null,
        status: "LOGGED",
        actor_id: session?.userId ?? null,
        occurred_at: new Date().toISOString(),
      }).select("id").single();
      if (insertError) throw insertError;
      if (tagged.length) {
        const { error: mentionError } = await supabase.rpc("add_communication_mentions", {
          _communication_id: saved.id,
          _user_ids: tagged,
        });
        if (mentionError) throw new Error(`Saved, but tagging failed: ${mentionError.message}`);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["os-communications"] });
      setTagged([]);
      setForm({ comm_type: "CALL", direction: "OUTBOUND", subject: "", body: "", relationKey: "" });
    },
  });

  const staffName = (id: string | null) =>
    data?.staff.find((person) => person.id === id)?.full_name ?? "DPG";

  return (
    <>
      <OsPageHeader
        eyebrow="Customer relationships"
        title="COMMUNICATIONS"
        subtitle="Review every customer touchpoint, prepare messages, and keep activity connected to the right record."
        actions={
          <OsButton onClick={() => setComposerRelation(data?.relations[0] ?? null)}>
            <Mail className="size-4" />
            Prepare email
          </OsButton>
        }
      />

      {composerRelation ? (
        <div className="mb-5">
          <CommunicationComposer
            context={{
              contactId: composerRelation.contactId,
              recipient: composerRelation.email,
              recipientName: composerRelation.name,
              relatedType: composerRelation.type,
              relatedId: composerRelation.id,
              relatedLabel: composerRelation.label,
            }}
            onClose={() => setComposerRelation(null)}
          />
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <OsCard>
            <OsSectionTitle>Log a communication</OsSectionTitle>
            <div className="space-y-3">
              <OsSelect
                label="Type"
                value={form.comm_type}
                onChange={(event) => setForm({ ...form, comm_type: event.target.value })}
              >
                {COMM_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {labelize(type)}
                  </option>
                ))}
              </OsSelect>
              <OsSelect
                label="Direction"
                value={form.direction}
                disabled={form.comm_type === "NOTE" || form.comm_type === "MEETING"}
                onChange={(event) => setForm({ ...form, direction: event.target.value })}
              >
                <option value="OUTBOUND">Outbound</option>
                <option value="INBOUND">Inbound</option>
                <option value="INTERNAL">Internal</option>
              </OsSelect>
              <OsSelect
                label="Related customer or record"
                value={form.relationKey}
                onChange={(event) => setForm({ ...form, relationKey: event.target.value })}
              >
                <option value="">No linked record</option>
                {data?.relations.map((item) => (
                  <option key={item.key} value={item.key}>
                    {labelize(item.type)} · {item.label}
                  </option>
                ))}
              </OsSelect>
              <OsInput
                label="Subject"
                value={form.subject}
                onChange={(event) => setForm({ ...form, subject: event.target.value })}
              />
              <OsTextarea
                label="Details"
                rows={6}
                value={form.body}
                onChange={(event) => setForm({ ...form, body: event.target.value })}
              />
              <fieldset>
                <legend className="mb-2 text-xs font-medium text-muted-foreground">
                  Tag teammates (they get a notification)
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {(data?.staff ?? [])
                    .filter((person) => person.id !== session?.userId)
                    .map((person) => {
                      const on = tagged.includes(person.id);
                      return (
                        <button
                          key={person.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setTagged(on ? tagged.filter((id) => id !== person.id) : [...tagged, person.id])
                          }
                          className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                            on
                              ? "border-accent bg-accent text-accent-foreground"
                              : "border-[var(--os-border)] text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          @{person.full_name ?? "Teammate"}
                        </button>
                      );
                    })}
                </div>
              </fieldset>
            </div>
            {log.error ? (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {log.error.message}
              </p>
            ) : null}
            {log.isSuccess ? (
              <p role="status" className="mt-3 text-sm text-accent">
                Communication saved to the linked timeline.
              </p>
            ) : null}
            <OsButton className="mt-4 w-full" disabled={log.isPending} onClick={() => log.mutate()}>
              {log.isPending ? "Saving…" : "Save to timeline"}
            </OsButton>
          </OsCard>

          <OsCard>
            <OsSectionTitle>Email templates</OsSectionTitle>
            <p className="text-sm text-muted-foreground">
              Seven professional starting points are available in the composer. Messages remain
              drafts until delivery is connected.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              {Object.keys(MESSAGE_TEMPLATES).join(" · ")}
            </p>
          </OsCard>
        </aside>

        <section className="min-w-0 space-y-4">
          <OsCard>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
                <input
                  aria-label="Search communications"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search subject, message, customer, or status"
                  className="h-10 w-full rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] pl-9 pr-3 text-sm text-foreground"
                />
              </div>
              <OsSelect
                aria-label="Direction filter"
                value={direction}
                onChange={(event) => setDirection(event.target.value)}
              >
                <option value="all">All directions</option>
                <option value="OUTBOUND">Outbound</option>
                <option value="INBOUND">Inbound</option>
                <option value="INTERNAL">Internal</option>
              </OsSelect>
            </div>
            <div className="mt-4">
              <OsFilterBar
                active={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { id: "all", label: "All", count: data?.comms.length ?? 0 },
                  {
                    id: "mentions",
                    label: "Mentions me",
                    count: (data?.mentions ?? []).filter((m) => m.mentioned_user_id === session?.userId).length,
                  },
                  ...COMM_TYPES.map((type) => ({
                    id: type,
                    label: labelize(type),
                    count: data?.comms.filter((item) => item.comm_type === type).length ?? 0,
                  })),
                ]}
              />
            </div>
          </OsCard>

          {error ? (
            <OsCard>
              <p role="alert" className="text-destructive">
                Could not load communications: {error.message}
              </p>
              <OsActionButton action="open" className="mt-3" onClick={() => void refetch()}>
                Try again
              </OsActionButton>
            </OsCard>
          ) : null}
          {isLoading ? (
            <OsCard>
              <OsEmpty message="Loading communication history…" />
            </OsCard>
          ) : null}
          {!isLoading && !error && list.length === 0 ? (
            <OsCard>
              <OsEmpty message="No communications match these filters." />
            </OsCard>
          ) : null}

          <div className="space-y-2">
            {list.map((item) => (
              <article
                key={item.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg border border-[var(--os-border)] bg-[var(--os-card)] p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <OsPill label={labelize(item.comm_type)} tone="accent" />
                    <OsPill label={labelize(item.direction)} />
                    <OsPill label={labelize(item.status)} />
                  </div>
                  <p className="mt-3 font-medium text-foreground">{item.subject ?? "No subject"}</p>
                  {item.body ? (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.body}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {shortDate(item.occurred_at)} · {staffName(item.actor_id)}
                    {item.related_label ? ` · ${item.related_label}` : ""}
                  </p>
                  {item.related_type === "contact" && item.related_id ? (
                    <Link
                      to="/os/contacts/$id"
                      params={{ id: item.related_id }}
                      className="mt-2 inline-block text-xs text-accent"
                    >
                      Open contact →
                    </Link>
                  ) : null}
                  {item.related_type === "lead" && item.related_id ? (
                    <Link
                      to="/os/leads/$id"
                      params={{ id: item.related_id }}
                      className="mt-2 inline-block text-xs text-accent"
                    >
                      Open lead →
                    </Link>
                  ) : null}
                  {item.related_type === "opportunity" && item.related_id ? (
                    <Link
                      to="/os/opportunities/$id"
                      params={{ id: item.related_id }}
                      className="mt-2 inline-block text-xs text-accent"
                    >
                      Open opportunity →
                    </Link>
                  ) : null}
                  {item.related_type === "project" && item.related_id ? (
                    <Link
                      to="/os/projects/$id"
                      params={{ id: item.related_id }}
                      className="mt-2 inline-block text-xs text-accent"
                    >
                      Open project →
                    </Link>
                  ) : null}
                </div>
                <OsActionButton action="open" onClick={() => setSelected(item)}>
                  Inspect
                </OsActionButton>
              </article>
            ))}
          </div>
        </section>
      </div>

      {selected ? (
        <div
          className="fixed inset-0 z-50 grid place-items-end bg-background/70 p-3 sm:place-items-center"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[85dvh] w-full max-w-2xl overflow-y-auto"
            onClick={(event) => event.stopPropagation()}
          >
            <OsCard>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <OsSectionTitle>{selected.subject ?? "Communication"}</OsSectionTitle>
                  <div className="flex flex-wrap gap-2">
                    <OsPill label={labelize(selected.comm_type)} tone="accent" />
                    <OsPill label={labelize(selected.direction)} />
                    <OsPill label={labelize(selected.status)} />
                  </div>
                </div>
                <OsButton variant="ghost" onClick={() => setSelected(null)}>
                  Close
                </OsButton>
              </div>
              <p className="mt-5 whitespace-pre-wrap text-sm text-foreground">
                {selected.body || "No message body recorded."}
              </p>
              <p className="mt-5 text-xs text-muted-foreground">
                {shortDate(selected.occurred_at)} · {staffName(selected.actor_id)}
                {selected.related_label ? ` · ${selected.related_label}` : ""}
              </p>
            </OsCard>
          </div>
        </div>
      ) : null}
    </>
  );
}
