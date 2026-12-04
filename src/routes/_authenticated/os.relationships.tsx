import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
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
  relativeDays,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/relationships")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Relationships — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: RelationshipsPage,
});

type Health = "Strong" | "Healthy" | "Needs attention" | "Dormant";

function daysSince(value: string | null): number | null {
  if (!value) return null;
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

// Transparent, explainable rules — not a black-box score.
function health(lastInteraction: string | null, openOpportunities: number, historicalProjects: number) {
  const days = daysSince(lastInteraction);
  if (days === null || days > 180) {
    return { level: "Dormant" as Health, reason: "No contact logged in over six months" };
  }
  if (days <= 30 && (openOpportunities > 0 || historicalProjects > 0)) {
    return { level: "Strong" as Health, reason: `Contact within 30 days and ${openOpportunities} open opportunities` };
  }
  if (days <= 90) {
    return { level: "Healthy" as Health, reason: `Last contact ${days} days ago` };
  }
  return { level: "Needs attention" as Health, reason: `No contact in ${days} days` };
}

function tone(level: Health) {
  if (level === "Strong") return "good" as const;
  if (level === "Needs attention") return "accent" as const;
  if (level === "Dormant") return "warn" as const;
  return "muted" as const;
}

function useRelationships() {
  return useQuery({
    queryKey: ["os-relationships"],
    queryFn: async () => {
      const [rels, companies, contacts, profiles, opportunities, projects] = await Promise.all([
        supabase.from("relationships").select("*").order("tier"),
        supabase.from("companies").select("id, name, company_type"),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("profiles").select("id, full_name"),
        supabase.from("opportunities").select("id, relationship_id, company_id, stage, estimated_value"),
        supabase.from("projects").select("id, relationship_id, company_id, contract_value"),
      ]);
      const companyMap = new Map((companies.data ?? []).map((c) => [c.id, c]));
      const contactMap = new Map((contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]));
      const ownerMap = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));

      return (rels.data ?? []).map((r) => {
        const opps = (opportunities.data ?? []).filter(
          (o) => o.relationship_id === r.id || (r.company_id && o.company_id === r.company_id),
        );
        const projs = (projects.data ?? []).filter(
          (p) => p.relationship_id === r.id || (r.company_id && p.company_id === r.company_id),
        );
        const openOpps = opps.filter((o) => !["WON", "LOST"].includes(o.stage));
        return {
          ...r,
          name: r.company_id
            ? companyMap.get(r.company_id)?.name ?? "Company"
            : contactMap.get(r.contact_id ?? "") ?? "Contact",
          ownerName: r.owner_id ? ownerMap.get(r.owner_id) ?? null : null,
          opportunityCount: opps.length,
          pipeline: openOpps.reduce((s, o) => s + Number(o.estimated_value), 0),
          projectCount: projs.length,
          revenue: projs.reduce((s, p) => s + Number(p.contract_value), 0),
          ...health(r.last_interaction_at, openOpps.length, projs.length),
        };
      });
    },
  });
}

function RelationshipsPage() {
  const { data: rels = [], isLoading } = useRelationships();
  const [filter, setFilter] = useState("all");

  const visible = filter === "all" ? rels : rels.filter((r) => r.level.toLowerCase().replace(" ", "-") === filter);
  const count = (level: Health) => rels.filter((r) => r.level === level).length;

  return (
    <>
      <OsPageHeader
        eyebrow="CRM"
        title="Relationships"
        subtitle="The partners who send DPG work — and how warm each one is."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsMetric label="Relationships" value={String(rels.length)} accent />
        <OsMetric label="Strategic" value={String(rels.filter((r) => r.tier === "STRATEGIC").length)} />
        <OsMetric label="Partner revenue" value={money(rels.reduce((s, r) => s + r.revenue, 0))} />
        <OsMetric label="Need attention" value={String(count("Needs attention") + count("Dormant"))} />
      </div>

      <OsFilterBar
        active={filter}
        onChange={setFilter}
        options={[
          { id: "all", label: "All", count: rels.length },
          { id: "strong", label: "Strong", count: count("Strong") },
          { id: "healthy", label: "Healthy", count: count("Healthy") },
          { id: "needs-attention", label: "Needs attention", count: count("Needs attention") },
          { id: "dormant", label: "Dormant", count: count("Dormant") },
        ]}
      />

      {isLoading ? (
        <OsCard>
          <OsEmpty message="Loading relationships…" />
        </OsCard>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visible.map((r) => (
            <OsCard key={r.id}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  {r.company_id ? (
                    <Link
                      to="/os/companies/$id"
                      params={{ id: r.company_id }}
                      className="text-base font-semibold text-foreground hover:text-accent"
                    >
                      {r.name}
                    </Link>
                  ) : (
                    <p className="text-base font-semibold text-foreground">{r.name}</p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {r.relationship_type} · owner {r.ownerName ?? "unassigned"}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <OsPill label={labelize(r.tier)} tone={r.tier === "STRATEGIC" ? "accent" : "muted"} />
                  <OsPill label={r.level} tone={tone(r.level)} />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-4 gap-2 border-y border-[var(--os-border)] py-3 text-center">
                <div>
                  <p className="display text-base text-foreground">{r.opportunityCount}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Opps</p>
                </div>
                <div>
                  <p className="display text-base text-foreground">{r.projectCount}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Projects</p>
                </div>
                <div>
                  <p className="display text-base text-accent">{money(r.revenue)}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Revenue</p>
                </div>
                <div>
                  <p className="display text-base text-foreground">{r.introductions}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Intros</p>
                </div>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                {r.reason} · pipeline {money(r.pipeline)} · last contact {relativeDays(r.last_interaction_at)}
              </p>
            </OsCard>
          ))}
          {visible.length === 0 ? (
            <OsCard>
              <OsEmpty message="No relationships in this view." />
            </OsCard>
          ) : null}
        </div>
      )}

      <OsCard className="mt-5">
        <OsSectionTitle>How health is decided</OsSectionTitle>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li>Strong — contact within 30 days and active opportunities or completed work.</li>
          <li>Healthy — contact within the last 90 days.</li>
          <li>Needs attention — no contact in 90 to 180 days.</li>
          <li>Dormant — no contact logged in over six months.</li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          These are plain business rules you can see and change — not a hidden score.
        </p>
      </OsCard>
    </>
  );
}
