import { RecordTimeline } from "@/components/os/record-timeline";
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
  OsPageHeader,
  OsPill,
  OsSectionTitle,
  OsTabs,
  relativeDays,
  shortDate,
} from "@/components/os/os-ui";

export const Route = createFileRoute("/_authenticated/os/contacts/$id")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Contact — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: ContactDetail,
});

function useContact(id: string) {
  return useQuery({
    queryKey: ["os-contact", id],
    queryFn: async () => {
      const { data: contact } = await supabase
        .from("contacts")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      const [company, owner, opportunities, projects, comms, activities, files] = await Promise.all(
        [
          contact?.company_id
            ? supabase
                .from("companies")
                .select("id, name, company_type")
                .eq("id", contact.company_id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          contact?.owner_id
            ? supabase.from("profiles").select("full_name").eq("id", contact.owner_id).maybeSingle()
            : Promise.resolve({ data: null }),
          supabase
            .from("opportunities")
            .select("id, opportunity_code, name, stage, estimated_value")
            .eq("contact_id", id),
          supabase
            .from("projects")
            .select("id, project_code, name, status, progress, contract_value")
            .eq("contact_id", id),
          supabase
            .from("communications")
            .select("id, comm_type, subject, body, occurred_at")
            .eq("contact_id", id)
            .order("occurred_at", { ascending: false }),
          supabase
            .from("activities")
            .select("id, title, body, created_at")
            .eq("related_type", "contact")
            .eq("related_id", id)
            .order("created_at", { ascending: false }),
          supabase
            .from("files")
            .select("id, filename, category, created_at")
            .eq("related_type", "contact")
            .eq("related_id", id),
        ],
      );
      return {
        contact,
        company: company.data,
        ownerName: owner.data?.full_name ?? null,
        opportunities: opportunities.data ?? [],
        projects: projects.data ?? [],
        comms: comms.data ?? [],
        activities: activities.data ?? [],
        files: files.data ?? [],
      };
    },
  });
}

function ContactDetail() {
  const { id } = useParams({ from: "/_authenticated/os/contacts/$id" });
  const { data, isLoading } = useContact(id);
  const [tab, setTab] = useState("overview");

  if (isLoading) return <OsEmpty message="Loading contact…" />;
  const c = data?.contact;
  if (!c) return <OsEmpty message="That contact no longer exists." />;

  return (
    <>
      <Link
        to="/os/contacts"
        className="mb-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All contacts
      </Link>

      <OsPageHeader
        eyebrow={data?.company ? data.company.name : labelize(c.contact_type)}
        title={`${c.first_name} ${c.last_name}`}
        subtitle={[c.role_title, c.city, c.state].filter(Boolean).join(" · ")}
        actions={<OsEditRecordButton table="contacts" id={c.id} />}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <OsCard className="p-4">
          <OsField
            label="Phone"
            value={
              c.phone ? (
                <a href={`tel:${c.phone}`} className="hover:text-accent">
                  {c.phone}
                </a>
              ) : (
                "—"
              )
            }
          />
        </OsCard>
        <OsCard className="p-4">
          <OsField
            label="Email"
            value={
              c.email ? (
                <a href={`mailto:${c.email}`} className="hover:text-accent">
                  {c.email}
                </a>
              ) : (
                "—"
              )
            }
          />
        </OsCard>
        <OsCard className="p-4">
          <OsField label="Relationship owner" value={data?.ownerName ?? "—"} />
        </OsCard>
        <OsCard className="p-4">
          <OsField
            label="Last / next interaction"
            value={`${relativeDays(c.last_interaction_at)} · next ${shortDate(c.next_interaction_at)}`}
          />
        </OsCard>
      </div>

      <OsTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "opportunities", label: "Opportunities" },
          { id: "projects", label: "Projects" },
          { id: "comms", label: "History" },
          { id: "files", label: "Files" },
        ]}
      />

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <OsCard>
            <OsSectionTitle>Details</OsSectionTitle>
            <div className="grid gap-4 sm:grid-cols-2">
              <OsField label="Address" value={c.address ?? "—"} />
              <OsField
                label="City"
                value={[c.city, c.state, c.postal_code].filter(Boolean).join(", ") || "—"}
              />
              <OsField label="Lead source" value={c.lead_source ?? "—"} />
              <OsField label="Relationship category" value={c.relationship_category ?? "—"} />
            </div>
            {c.notes ? <p className="mt-4 text-sm text-muted-foreground">{c.notes}</p> : null}
          </OsCard>

          <OsCard>
            <OsSectionTitle>Timeline</OsSectionTitle>
            {(data?.activities ?? []).length === 0 ? (
              <OsEmpty message="Nothing logged yet." />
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
        </div>
      ) : null}

      {tab === "opportunities" ? (
        <OsCard>
          {(data?.opportunities ?? []).length === 0 ? (
            <OsEmpty message="No opportunities for this contact." />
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
            <OsEmpty message="No projects for this contact." />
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

      {tab === "comms" ? <RecordTimeline contactId={id} /> : null}
      {false ? (
        <OsCard>
          {(data?.comms ?? []).length === 0 ? (
            <OsEmpty message="No communications logged." />
          ) : (
            <ul className="space-y-4">
              {(data?.comms ?? []).map((m) => (
                <li key={m.id} className="border-l-2 border-[var(--os-border)] pl-4">
                  <div className="flex items-center gap-2">
                    <OsPill label={labelize(m.comm_type)} />
                    <span className="text-xs text-muted-foreground">
                      {shortDate(m.occurred_at)}
                    </span>
                  </div>
                  {m.subject ? (
                    <p className="mt-1 text-sm font-medium text-foreground">{m.subject}</p>
                  ) : null}
                  {m.body ? <p className="text-sm text-muted-foreground">{m.body}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "files" ? (
        <OsCard>
          {(data?.files ?? []).length === 0 ? (
            <OsEmpty message="No files attached." />
          ) : (
            <ul className="divide-y divide-[var(--os-border)]">
              {(data?.files ?? []).map((f) => (
                <li key={f.id} className="flex items-center justify-between py-3 text-sm">
                  <span className="text-foreground">{f.filename}</span>
                  <OsPill label={labelize(f.category)} />
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}
    </>
  );
}
