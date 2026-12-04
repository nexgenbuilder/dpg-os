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

export const Route = createFileRoute("/_authenticated/os/opportunities/")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Opportunities — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: OpportunitiesPage,
});

export const OPEN_STAGES = [
  "QUALIFIED",
  "SITE_VISIT",
  "DESIGN_SCOPE",
  "ESTIMATE",
  "PROPOSAL",
  "NEGOTIATION",
] as const;

export function useOpportunities() {
  return useQuery({
    queryKey: ["os-opportunities"],
    queryFn: async () => {
      const [opps, profiles, contacts, companies] = await Promise.all([
        supabase
          .from("opportunities")
          .select(
            "id, opportunity_code, name, stage, estimated_value, probability, project_types, expected_close_date, proposal_sent_at, assigned_to, contact_id, company_id, relationship_id, lead_id, lead_source, city, next_action, next_action_at, won_at, created_at",
          )
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("id, full_name"),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("companies").select("id, name"),
      ]);
      const reps = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      for (const result of [opps, profiles, contacts, companies]) {
        if (result.error) throw result.error;
      }
      const people = new Map(
        (contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]),
      );
      const orgs = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
      return (opps.data ?? []).map((o) => ({
        ...o,
        rep: o.assigned_to ? (reps.get(o.assigned_to) ?? null) : null,
        contactName: o.contact_id ? (people.get(o.contact_id) ?? null) : null,
        companyName: o.company_id ? (orgs.get(o.company_id) ?? null) : null,
      }));
    },
  });
}

function stageTone(stage: string) {
  if (stage === "WON") return "good" as const;
  if (stage === "LOST") return "warn" as const;
  if (stage === "PROPOSAL" || stage === "NEGOTIATION") return "accent" as const;
  return "muted" as const;
}

function OpportunitiesPage() {
  const { data: session } = useOsSession();
  const { data: opps = [], isLoading, error, refetch } = useOpportunities();
  const [view, setView] = useState<"kanban" | "table" | "forecast">("kanban");
  const [scope, setScope] = useState<"all" | "mine">("all");
  const [search, setSearch] = useState("");

  const query = search.trim().toLowerCase();
  const scoped = (
    scope === "mine" ? opps.filter((o) => o.assigned_to === session?.userId) : opps
  ).filter(
    (opportunity) =>
      !query ||
      [
        opportunity.name,
        opportunity.opportunity_code,
        opportunity.contactName,
        opportunity.companyName,
        opportunity.city,
        opportunity.rep,
        opportunity.next_action,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
  );
  const open = scoped.filter((o) => (OPEN_STAGES as readonly string[]).includes(o.stage));
  const openValue = open.reduce((s, o) => s + Number(o.estimated_value ?? 0), 0);
  const weighted = open.reduce(
    (s, o) => s + (Number(o.estimated_value ?? 0) * Number(o.probability ?? 0)) / 100,
    0,
  );
  const wonThisMonth = scoped.filter((o) => {
    if (o.stage !== "WON" || !o.won_at) return false;
    const d = new Date(o.won_at);
    const n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  });

  return (
    <>
      <OsPageHeader
        eyebrow="CRM"
        title="Sales pipeline"
        subtitle="Track each opportunity from first meeting to signed work."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsMetric label="Open deals" value={String(open.length)} accent />
        <OsMetric label="Pipeline value" value={money(openValue)} />
        <OsMetric label="Weighted forecast" value={money(weighted)} hint="Value × probability" />
        <OsMetric
          label="Won this month"
          value={money(wonThisMonth.reduce((s, o) => s + Number(o.estimated_value ?? 0), 0))}
          hint={`${wonThisMonth.length} deals`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <OsFilterBar
          options={[
            { id: "all", label: "All deals", count: opps.length },
            {
              id: "mine",
              label: "My pipeline",
              count: opps.filter((o) => o.assigned_to === session?.userId).length,
            },
          ]}
          active={scope}
          onChange={(id) => setScope(id as typeof scope)}
        />
        <OsFilterBar
          options={[
            { id: "kanban", label: "Kanban" },
            { id: "table", label: "Table" },
            { id: "forecast", label: "Forecast" },
          ]}
          active={view}
          onChange={(id) => setView(id as typeof view)}
        />
      </div>

      <label className="mb-4 flex min-h-11 max-w-lg items-center gap-2 rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 focus-within:border-accent">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="sr-only">Search opportunities</span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search deal, customer, owner, next action…"
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      {error ? (
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            Could not load the pipeline: {error.message}
          </p>
          <button
            className="mt-3 text-sm font-medium text-accent hover:underline"
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </OsCard>
      ) : isLoading ? (
        <OsEmpty message="Loading pipeline…" />
      ) : null}

      {!isLoading && !error && view === "kanban" ? (
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          {OPEN_STAGES.map((stage) => {
            const cards = scoped.filter((o) => o.stage === stage);
            const total = cards.reduce((s, o) => s + Number(o.estimated_value ?? 0), 0);
            return (
              <div
                key={stage}
                className="rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] p-3"
              >
                <div className="mb-3 flex items-baseline justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {labelize(stage)}
                  </p>
                  <span className="text-[10px] text-muted-foreground">{cards.length}</span>
                </div>
                <p className="display mb-3 text-sm text-accent">{money(total)}</p>
                <div className="space-y-2">
                  {cards.map((o) => (
                    <Link
                      key={o.id}
                      to="/os/opportunities/$id"
                      params={{ id: o.id }}
                      className="block rounded-sm border border-[var(--os-border)] bg-[var(--os-card)] p-3 transition-colors hover:border-accent/60"
                    >
                      <p className="text-sm font-medium text-foreground">{o.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {o.companyName ?? o.contactName ?? o.city ?? "—"}
                      </p>
                      <p className="display mt-2 text-base text-foreground">
                        {money(Number(o.estimated_value ?? 0))}
                      </p>
                      <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        {o.rep ?? "Unassigned"} · {o.probability}%
                      </p>
                      <span className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-[var(--os-border)] bg-[var(--os-surface)] px-3 text-xs font-medium text-foreground">
                        Open opportunity →
                      </span>
                    </Link>
                  ))}
                  {cards.length === 0 ? (
                    <p className="py-3 text-center text-xs text-muted-foreground">Empty</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {!isLoading && !error && view === "table" ? (
        <OsCard className="overflow-x-auto p-0">
          <OsTable head={["Deal", "Stage", "Value", "Prob.", "Owner", "Close", "Actions"]}>
            {scoped.map((o) => (
              <tr key={o.id} className="border-b border-[var(--os-border)] last:border-0">
                <td className="px-4 py-3">
                  <Link
                    to="/os/opportunities/$id"
                    params={{ id: o.id }}
                    className="font-medium text-foreground hover:text-accent"
                  >
                    {o.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {o.opportunity_code} · {o.companyName ?? o.contactName ?? "—"}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <OsPill label={labelize(o.stage)} tone={stageTone(o.stage)} />
                </td>
                <td className="px-4 py-3 text-foreground">
                  {money(Number(o.estimated_value ?? 0))}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{o.probability}%</td>
                <td className="px-4 py-3 text-muted-foreground">{o.rep ?? "Unassigned"}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {shortDate(o.expected_close_date)}
                </td>
                <td className="os-actions-cell">
                  <OsActions>
                    <OsActionLink to="/os/opportunities/$id" params={{ id: o.id }}>
                      Open opportunity
                    </OsActionLink>
                    <OsEditRecordButton table="opportunities" id={o.id} label="Edit" />
                  </OsActions>
                </td>
              </tr>
            ))}
          </OsTable>
        </OsCard>
      ) : null}

      {!isLoading && !error && view === "forecast" ? (
        <OsCard>
          <OsSectionTitle>Weighted forecast by stage</OsSectionTitle>
          <div className="space-y-3">
            {OPEN_STAGES.map((stage) => {
              const cards = scoped.filter((o) => o.stage === stage);
              const total = cards.reduce((s, o) => s + Number(o.estimated_value ?? 0), 0);
              const w = cards.reduce(
                (s, o) => s + (Number(o.estimated_value ?? 0) * Number(o.probability ?? 0)) / 100,
                0,
              );
              return (
                <div
                  key={stage}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--os-border)] pb-2 last:border-0"
                >
                  <p className="text-sm text-foreground">{labelize(stage)}</p>
                  <p className="text-xs text-muted-foreground">
                    {cards.length} deals · {money(total)} pipeline ·{" "}
                    <span className="text-accent">{money(w)} weighted</span>
                  </p>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Weighted forecast multiplies each deal value by its stage probability. Every figure
            comes from stored records, not page calculations.
          </p>
        </OsCard>
      ) : null}
    </>
  );
}
