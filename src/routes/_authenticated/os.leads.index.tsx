import { OsTable } from "@/components/os/os-form";
import { OsActions, OsActionLink } from "@/components/os/os-actions";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import {
  labelize,
  money,
  OsCard,
  OsEmpty,
  OsFilterBar,
  OsMetric,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/leads/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Leads — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: LeadsPage,
});

const STAGES = ["NEW", "CONTACTED", "QUALIFYING", "QUALIFIED", "CONVERTED"] as const;

export function useLeads() {
  return useQuery({
    queryKey: ["os-leads"],
    queryFn: async () => {
      const [leads, profiles] = await Promise.all([
        supabase
          .from("leads")
          .select(
            "id, lead_code, first_name, last_name, city, state, email, phone, project_types, estimated_budget, source, status, priority, assigned_to, next_action, next_action_at, last_contact_at, created_at, archived",
          )
          .eq("archived", false)
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name"),
      ]);
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      if (leads.error) throw leads.error;
      if (profiles.error) throw profiles.error;
      return (leads.data ?? []).map((l) => ({
        ...l,
        assignee: l.assigned_to ? (names.get(l.assigned_to) ?? null) : null,
      }));
    },
  });
}

function priorityTone(priority: string) {
  return priority === "URGENT" || priority === "HIGH" ? "accent" : "muted";
}

function LeadsPage() {
  const { data: session } = useOsSession();
  const { data: leads = [], isLoading, error, refetch } = useLeads();
  const [view, setView] = useState("all");
  const [layout, setLayout] = useState<"table" | "board">("table");
  const [search, setSearch] = useState("");

  const now = Date.now();
  type Lead = (typeof leads)[number];
  const filters: Record<"all" | "mine" | "unassigned" | "new" | "followup", (l: Lead) => boolean> =
    {
      all: () => true,
      mine: (l) => l.assigned_to === session?.userId,
      unassigned: (l) => !l.assigned_to,
      new: (l) => l.status === "NEW",
      followup: (l) => !!l.next_action_at && new Date(l.next_action_at).getTime() <= now,
    };

  const query = search.trim().toLowerCase();
  const visible = leads
    .filter(filters[view as keyof typeof filters] ?? filters.all)
    .filter(
      (lead) =>
        !query ||
        [
          lead.first_name,
          lead.last_name,
          lead.lead_code,
          lead.city,
          lead.email,
          lead.phone,
          lead.source,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query)),
    );
  const openLeads = leads.filter((l) => !["CONVERTED", "LOST", "UNQUALIFIED"].includes(l.status));
  const pipelineValue = openLeads.reduce((s, l) => s + Number(l.estimated_budget ?? 0), 0);

  return (
    <>
      <OsPageHeader
        eyebrow="CRM"
        title="Leads"
        subtitle="Every inbound inquiry, routed to the right person."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsMetric label="Open leads" value={String(openLeads.length)} accent />
        <OsMetric label="Estimated value" value={money(pipelineValue)} />
        <OsMetric
          label="Unassigned"
          value={String(leads.filter((l) => !l.assigned_to).length)}
          hint="Needs an owner"
        />
        <OsMetric
          label="Follow-up due"
          value={String(leads.filter(filters.followup).length)}
          hint="Next action date has passed"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <OsFilterBar
          active={view}
          onChange={setView}
          options={[
            { id: "all", label: "All", count: leads.length },
            { id: "mine", label: "My leads", count: leads.filter(filters.mine).length },
            {
              id: "unassigned",
              label: "Unassigned",
              count: leads.filter(filters.unassigned).length,
            },
            { id: "new", label: "New", count: leads.filter(filters.new).length },
            {
              id: "followup",
              label: "Follow-up due",
              count: leads.filter(filters.followup).length,
            },
          ]}
        />
        <OsFilterBar
          active={layout}
          onChange={(id) => setLayout(id as "table" | "board")}
          options={[
            { id: "table", label: "Table" },
            { id: "board", label: "Board" },
          ]}
        />
      </div>

      <label className="mb-4 flex min-h-11 max-w-lg items-center gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 focus-within:border-accent">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="sr-only">Search leads</span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, code, location, email, phone…"
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      {error ? (
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            Could not load leads: {error.message}
          </p>
          <button
            className="mt-3 text-sm font-medium text-accent hover:underline"
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </OsCard>
      ) : isLoading ? (
        <OsCard>
          <OsEmpty message="Loading leads…" />
        </OsCard>
      ) : layout === "table" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable
            head={[
              "Lead",
              "Scope",
              "Budget",
              "Source",
              "Owner",
              "Status",
              "Next action",
              "Actions",
            ]}
          >
            {visible.map((l) => (
              <tr
                key={l.id}
                className="border-b border-[var(--os-border)]/60 hover:bg-[var(--os-surface)]"
              >
                <td className="px-4 py-3">
                  <Link
                    to="/os/leads/$id"
                    params={{ id: l.id }}
                    className="font-medium text-foreground hover:text-accent"
                  >
                    {l.first_name} {l.last_name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {l.lead_code} · {l.city ?? "—"}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {(l.project_types ?? []).map((t) => labelize(t)).join(", ") || "—"}
                </td>
                <td className="px-4 py-3">
                  {l.estimated_budget ? money(Number(l.estimated_budget)) : "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{l.source ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{l.assignee ?? "Unassigned"}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-1.5">
                    <OsPill label={labelize(l.status)} />
                    <OsPill label={labelize(l.priority)} tone={priorityTone(l.priority)} />
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {l.next_action ?? "—"}
                  {l.next_action_at ? (
                    <span className="block">{shortDate(l.next_action_at)}</span>
                  ) : null}
                </td>
                <td className="os-actions-cell">
                  <OsActions>
                    <OsActionLink to="/os/leads/$id" params={{ id: l.id }}>
                      Open lead
                    </OsActionLink>
                    <OsEditRecordButton table="leads" id={l.id} label="Edit" />
                  </OsActions>
                </td>
              </tr>
            ))}
          </OsTable>
          {visible.length === 0 ? <OsEmpty message="No leads in this view." /> : null}
        </OsCard>
      ) : (
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {STAGES.map((stage) => {
            const column = visible.filter((l) => l.status === stage);
            return (
              <div
                key={stage}
                className="rounded-sm border border-[var(--os-border)] bg-[var(--os-panel)] p-3"
              >
                <OsSectionTitle>
                  {labelize(stage)} · {column.length}
                </OsSectionTitle>
                <div className="space-y-2">
                  {column.map((l) => (
                    <Link
                      key={l.id}
                      to="/os/leads/$id"
                      params={{ id: l.id }}
                      className="block rounded-sm border border-[var(--os-border)] bg-[var(--os-card)] p-3 hover:border-accent"
                    >
                      <p className="text-sm font-medium text-foreground">
                        {l.first_name} {l.last_name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{l.city ?? "—"}</p>
                      <p className="mt-2 text-xs text-accent">
                        {l.estimated_budget ? money(Number(l.estimated_budget)) : "Budget TBD"}
                      </p>
                      <span className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-xs font-medium text-foreground">
                        Open lead →
                      </span>
                    </Link>
                  ))}
                  {column.length === 0 ? (
                    <p className="py-3 text-center text-xs text-muted-foreground">Empty</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
