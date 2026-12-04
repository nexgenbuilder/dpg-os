import { OsActions, OsActionLink } from "@/components/os/os-actions";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  labelize,
  money,
  OsCard,
  OsEmpty,
  OsMetric,
  OsPageHeader,
  OsPill,
  relativeDays,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/companies/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Companies — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: CompaniesPage,
});

function useCompanies() {
  return useQuery({
    queryKey: ["os-companies"],
    queryFn: async () => {
      const [companies, contacts, opportunities, projects] = await Promise.all([
        supabase.from("companies").select("*").order("name"),
        supabase.from("contacts").select("id, company_id"),
        supabase.from("opportunities").select("id, company_id, stage, estimated_value"),
        supabase.from("projects").select("id, company_id, status, contract_value"),
      ]);
      return (companies.data ?? []).map((co) => {
        const companyOpps = (opportunities.data ?? []).filter((o) => o.company_id === co.id);
        const companyProjects = (projects.data ?? []).filter((p) => p.company_id === co.id);
        return {
          ...co,
          people: (contacts.data ?? []).filter((c) => c.company_id === co.id).length,
          pipeline: companyOpps
            .filter((o) => !["WON", "LOST"].includes(o.stage))
            .reduce((s, o) => s + Number(o.estimated_value), 0),
          revenue: companyProjects.reduce((s, p) => s + Number(p.contract_value), 0),
          projectCount: companyProjects.length,
        };
      });
    },
  });
}

function CompaniesPage() {
  const { data: companies = [], isLoading } = useCompanies();

  return (
    <>
      <OsPageHeader
        eyebrow="CRM"
        title="Companies"
        subtitle="Builders, architects, designers, suppliers and partners."
        actions={<OsEditRecordButton table="companies" />}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <OsMetric label="Companies" value={String(companies.length)} accent />
        <OsMetric
          label="Strategic partners"
          value={String(companies.filter((c) => c.relationship_tier === "STRATEGIC").length)}
        />
        <OsMetric
          label="Partner-sourced revenue"
          value={money(companies.reduce((s, c) => s + c.revenue, 0))}
        />
      </div>

      {isLoading ? (
        <OsCard>
          <OsEmpty message="Loading companies…" />
        </OsCard>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {companies.map((co) => (
            <article
              key={co.id}
              className="rounded-xl border border-[var(--os-border)] bg-[var(--os-card)] p-5 transition-colors hover:border-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-foreground">{co.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {labelize(co.company_type)}
                  </p>
                </div>
                <OsPill
                  label={labelize(co.relationship_tier)}
                  tone={co.relationship_tier === "STRATEGIC" ? "accent" : "muted"}
                />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="display text-lg text-accent">{co.people}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    People
                  </p>
                </div>
                <div>
                  <p className="display text-lg text-foreground">{co.projectCount}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Projects
                  </p>
                </div>
                <div>
                  <p className="display text-lg text-foreground">{money(co.revenue)}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    Revenue
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                Pipeline {money(co.pipeline)} · last contact {relativeDays(co.last_interaction_at)}
              </p>
              <div className="mt-5 border-t border-[var(--os-border)] pt-4">
                <OsActions>
                  <OsActionLink to="/os/companies/$id" params={{ id: co.id }}>
                    Open company
                  </OsActionLink>
                  <OsEditRecordButton table="companies" id={co.id} label="Edit" />
                </OsActions>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
