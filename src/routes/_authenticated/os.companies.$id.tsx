import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  labelize,
  money,
  OsCard,
  OsEmpty,
  OsField,
  OsMetric,
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  relativeDays,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/companies/$id")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Company — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: CompanyDetail,
});

function useCompany(id: string) {
  return useQuery({
    queryKey: ["os-company", id],
    queryFn: async () => {
      const [company, contacts, relationships, opportunities, projects, activities] =
        await Promise.all([
          supabase.from("companies").select("*").eq("id", id).maybeSingle(),
          supabase
            .from("contacts")
            .select("id, first_name, last_name, role_title, email, phone")
            .eq("company_id", id),
          supabase
            .from("relationships")
            .select("id, relationship_type, tier, introductions, notes, last_interaction_at")
            .eq("company_id", id),
          supabase
            .from("opportunities")
            .select("id, opportunity_code, name, stage, estimated_value, created_at")
            .eq("company_id", id),
          supabase
            .from("projects")
            .select("id, project_code, name, status, progress, contract_value")
            .eq("company_id", id),
          supabase
            .from("activities")
            .select("id, title, body, created_at")
            .eq("related_type", "company")
            .eq("related_id", id)
            .order("created_at", { ascending: false }),
        ]);
      return {
        company: company.data,
        contacts: contacts.data ?? [],
        relationships: relationships.data ?? [],
        opportunities: opportunities.data ?? [],
        projects: projects.data ?? [],
        activities: activities.data ?? [],
      };
    },
  });
}

function CompanyDetail() {
  const { id } = useParams({ from: "/_authenticated/os/companies/$id" });
  const { data, isLoading } = useCompany(id);
  const [tab, setTab] = useState("overview");

  if (isLoading) return <OsEmpty message="Loading company…" />;
  const co = data?.company;
  if (!co) return <OsEmpty message="That company no longer exists." />;

  const revenue = (data?.projects ?? []).reduce((s, p) => s + Number(p.contract_value), 0);
  const pipeline = (data?.opportunities ?? [])
    .filter((o) => !["WON", "LOST"].includes(o.stage))
    .reduce((s, o) => s + Number(o.estimated_value), 0);
  const won = (data?.opportunities ?? []).filter((o) => o.stage === "WON").length;

  return (
    <>
      <Link
        to="/os/companies"
        className="mb-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All companies
      </Link>

      <OsPageHeader
        eyebrow={labelize(co.company_type)}
        title={co.name}
        subtitle={[co.city, co.state].filter(Boolean).join(", ") || co.website || "—"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OsEditRecordButton table="companies" id={co.id} />
            <OsPill label={labelize(co.relationship_tier)} tone="accent" />
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsMetric label="Revenue generated" value={money(revenue)} accent />
        <OsMetric label="Current pipeline" value={money(pipeline)} />
        <OsMetric label="Opportunities won" value={String(won)} />
        <OsMetric label="Last contact" value={relativeDays(co.last_interaction_at)} />
      </div>

      <OsTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "people", label: "People" },
          { id: "opportunities", label: "Opportunities" },
          { id: "projects", label: "Projects" },
          { id: "activity", label: "Activity" },
        ]}
      />

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <OsCard>
            <OsSectionTitle>Company details</OsSectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <OsField label="Website" value={co.website ?? "—"} />
              <OsField label="Phone" value={co.phone ?? "—"} />
              <OsField label="Email" value={co.email ?? "—"} />
              <OsField label="Address" value={co.address ?? "—"} />
              <OsField label="Next interaction" value={shortDate(co.next_interaction_at)} />
              <OsField label="Tags" value={(co.tags ?? []).join(", ") || "—"} />
            </div>
            {co.notes ? <p className="mt-4 text-sm text-muted-foreground">{co.notes}</p> : null}
          </OsCard>

          <OsCard>
            <OsSectionTitle>Relationship</OsSectionTitle>
            {(data?.relationships ?? []).length === 0 ? (
              <OsEmpty message="No relationship record yet." />
            ) : (
              <ul className="space-y-4">
                {(data?.relationships ?? []).map((r) => (
                  <li key={r.id} className="rounded-sm border border-[var(--os-border)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">{r.relationship_type}</p>
                      <OsPill
                        label={labelize(r.tier)}
                        tone={r.tier === "STRATEGIC" ? "accent" : "muted"}
                      />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {r.introductions} introductions · last contact{" "}
                      {relativeDays(r.last_interaction_at)}
                    </p>
                    {r.notes ? (
                      <p className="mt-2 text-sm text-muted-foreground">{r.notes}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </OsCard>
        </div>
      ) : null}

      {tab === "people" ? (
        <OsCard>
          {(data?.contacts ?? []).length === 0 ? (
            <OsEmpty message="No contacts at this company yet." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {(data?.contacts ?? []).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <Link
                      to="/os/contacts/$id"
                      params={{ id: c.id }}
                      className="text-sm font-medium text-foreground hover:text-accent"
                    >
                      {c.first_name} {c.last_name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{c.role_title ?? "—"}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {c.phone ?? "—"} · {c.email ?? "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "opportunities" ? (
        <OsCard>
          {(data?.opportunities ?? []).length === 0 ? (
            <OsEmpty message="No opportunities from this company." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {(data?.opportunities ?? []).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm text-foreground">{o.name}</p>
                    <p className="text-xs text-muted-foreground">{o.opportunity_code}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <OsPill label={labelize(o.stage)} />
                    <span className="text-sm text-accent">{money(Number(o.estimated_value))}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "projects" ? (
        <OsCard>
          {(data?.projects ?? []).length === 0 ? (
            <OsEmpty message="No projects tied to this company." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {(data?.projects ?? []).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm text-foreground">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.project_code} · {labelize(p.status)} · {p.progress}%
                    </p>
                  </div>
                  <span className="text-sm text-accent">{money(Number(p.contract_value))}</span>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "activity" ? (
        <OsCard>
          {(data?.activities ?? []).length === 0 ? (
            <OsEmpty message="Nothing logged for this company yet." />
          ) : (
            <ul className="space-y-4">
              {(data?.activities ?? []).map((a) => (
                <li key={a.id} className="border-l-2 border-accent/50 pl-4">
                  <p className="text-sm text-foreground">{a.title}</p>
                  {a.body ? <p className="text-sm text-muted-foreground">{a.body}</p> : null}
                  <p className="mt-1 text-xs text-muted-foreground">{shortDate(a.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}
    </>
  );
}
