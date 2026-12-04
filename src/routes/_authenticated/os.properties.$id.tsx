import { OsActionLink, OsActions } from "@/components/os/os-actions";
import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  money,
  OsCard,
  OsEmpty,
  OsField,
  OsPageHeader,
  OsPill,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/properties/$id")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Property — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: PropertyDetail,
});

function PropertyDetail() {
  const { id } = Route.useParams();
  const { data, isLoading, error } = useQuery({
    queryKey: ["os-property", id],
    queryFn: async () => {
      const [property, projects, opps, estimates] = await Promise.all([
        supabase
          .from("properties")
          .select(
            "*, owner:owner_contact_id(id, first_name, last_name, email, phone), company:owner_company_id(id, name)",
          )
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("projects")
          .select("id, project_code, name, status, contract_value, start_date")
          .eq("property_id", id),
        supabase
          .from("opportunities")
          .select("id, opportunity_code, name, stage, estimated_value")
          .eq("property_id", id),
        supabase.from("estimates").select("id, estimate_code, name").eq("property_id", id),
      ]);
      for (const result of [property, projects, opps, estimates]) {
        if (result.error) throw result.error;
      }
      return {
        property: property.data,
        projects: projects.data ?? [],
        opportunities: opps.data ?? [],
        estimates: estimates.data ?? [],
      };
    },
  });

  if (error)
    return (
      <OsCard>
        <p role="alert">Unable to load this property. {error.message}</p>
      </OsCard>
    );
  if (isLoading)
    return (
      <OsCard>
        <OsEmpty message="Loading property…" />
      </OsCard>
    );
  const p = data?.property;
  if (!p)
    return (
      <OsCard>
        <OsEmpty message="Property not found." />
      </OsCard>
    );

  const owner = p.owner as {
    first_name: string;
    last_name: string;
    email: string | null;
    phone: string | null;
  } | null;

  return (
    <>
      <OsPageHeader
        eyebrow="Property"
        title={p.name ?? p.address}
        subtitle={[p.address, p.city, p.state, p.postal_code].filter(Boolean).join(", ")}
        actions={
          <OsActions>
            <OsActionLink to="/os/properties">All properties</OsActionLink>
            <OsEditRecordButton table="properties" id={p.id} />
          </OsActions>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <OsCard>
            <h2 className="display mb-4 text-xl">Opportunities</h2>
            {data.opportunities.length === 0 ? (
              <OsEmpty message="No opportunities at this property yet." />
            ) : (
              <ul className="space-y-2">
                {data.opportunities.map((o) => (
                  <li
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--os-border)] p-3"
                  >
                    <Link
                      to="/os/opportunities/$id"
                      params={{ id: o.id }}
                      className="text-sm hover:text-accent"
                    >
                      {o.opportunity_code} — {o.name}
                    </Link>
                    <OsActionLink to="/os/opportunities/$id" params={{ id: o.id }}>
                      Open opportunity
                    </OsActionLink>
                    <div className="flex items-center gap-3">
                      <OsPill label={o.stage} />
                      <span className="text-sm text-muted-foreground">
                        {money(Number(o.estimated_value))}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </OsCard>

          <OsCard>
            <h2 className="display mb-4 text-xl">Projects</h2>
            {data.projects.length === 0 ? (
              <OsEmpty message="No projects at this property yet." />
            ) : (
              <ul className="space-y-2">
                {data.projects.map((pr) => (
                  <li
                    key={pr.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--os-border)] p-3"
                  >
                    <Link
                      to="/os/projects/$id"
                      params={{ id: pr.id }}
                      className="text-sm hover:text-accent"
                    >
                      {pr.project_code} — {pr.name}
                    </Link>
                    <OsActionLink to="/os/projects/$id" params={{ id: pr.id }}>
                      Open project
                    </OsActionLink>
                    <div className="flex items-center gap-3">
                      <OsPill label={pr.status} />
                      <span className="text-sm text-muted-foreground">
                        {money(Number(pr.contract_value))}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {shortDate(pr.start_date)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </OsCard>

          <OsCard>
            <h2 className="display mb-4 text-xl">Estimates</h2>
            {data.estimates.length === 0 ? (
              <OsEmpty message="No estimates reference this property yet." />
            ) : (
              <ul className="space-y-2">
                {data.estimates.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--os-border)] p-3 text-sm"
                  >
                    <Link
                      to="/os/estimating/$id"
                      params={{ id: e.id }}
                      className="hover:text-accent"
                    >
                      {e.estimate_code} — {e.name}
                    </Link>
                    <OsActionLink to="/os/estimating/$id" params={{ id: e.id }}>
                      Open estimate
                    </OsActionLink>
                  </li>
                ))}
              </ul>
            )}
          </OsCard>
        </div>

        <div className="space-y-5">
          <OsCard>
            <h2 className="display mb-4 text-xl">Details</h2>
            <div className="space-y-3">
              <OsField
                label="Owner"
                value={owner ? `${owner.first_name} ${owner.last_name}` : "—"}
              />
              <OsField label="Email" value={owner?.email ?? "—"} />
              <OsField label="Phone" value={owner?.phone ?? "—"} />
              <OsField label="Type" value={p.property_type} />
              <OsField
                label="Lot size"
                value={p.lot_size_sqft ? `${Number(p.lot_size_sqft).toLocaleString()} sq ft` : "—"}
              />
              <OsField label="Access notes" value={p.access_notes ?? "—"} />
              <OsField label="Notes" value={p.notes ?? "—"} />
            </div>
          </OsCard>
        </div>
      </div>
    </>
  );
}
