import { OsEditRecordButton } from "@/components/os/os-record-editor";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";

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

export const Route = createFileRoute("/_authenticated/os/opportunities/$id")({
  head: () => ({
    meta: [{ title: "Opportunity — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: OpportunityDetail,
});

const STAGES = [
  "QUALIFIED",
  "SITE_VISIT",
  "DESIGN_SCOPE",
  "ESTIMATE",
  "PROPOSAL",
  "NEGOTIATION",
  "WON",
  "LOST",
];

function OpportunityDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: session } = useOsSession();
  const [tab, setTab] = useState("overview");
  const [creating, setCreating] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["os-opportunity", id],
    queryFn: async () => {
      const [opp, scopes, profiles, activities, comms, tasks] = await Promise.all([
        supabase.from("opportunities").select("*").eq("id", id).maybeSingle(),
        supabase
          .from("opportunity_scopes")
          .select("*")
          .eq("opportunity_id", id)
          .order("sort_order"),
        supabase.from("profiles").select("id, full_name"),
        supabase
          .from("activities")
          .select("*")
          .eq("related_type", "opportunity")
          .eq("related_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("communications")
          .select("*")
          .eq("related_type", "opportunity")
          .eq("related_id", id)
          .order("occurred_at", { ascending: false }),
        supabase
          .from("tasks")
          .select("*")
          .eq("related_type", "opportunity")
          .eq("related_id", id)
          .order("due_at"),
      ]);
      const reps = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
      const record = opp.data;
      let contactName: string | null = null;
      let companyName: string | null = null;
      let project: { id: string; project_code: string; name: string } | null = null;
      if (record?.contact_id) {
        const { data: c } = await supabase
          .from("contacts")
          .select("first_name, last_name")
          .eq("id", record.contact_id)
          .maybeSingle();
        contactName = c ? `${c.first_name} ${c.last_name}` : null;
      }
      if (record?.company_id) {
        const { data: c } = await supabase
          .from("companies")
          .select("name")
          .eq("id", record.company_id)
          .maybeSingle();
        companyName = c?.name ?? null;
      }
      const { data: p } = await supabase
        .from("projects")
        .select("id, project_code, name")
        .eq("opportunity_id", id)
        .maybeSingle();
      project = p ?? null;
      return {
        record,
        scopes: scopes.data ?? [],
        rep: record?.assigned_to ? (reps.get(record.assigned_to) ?? null) : null,
        contactName,
        companyName,
        project,
        activities: activities.data ?? [],
        comms: comms.data ?? [],
        tasks: tasks.data ?? [],
      };
    },
  });

  const setStage = useMutation({
    mutationFn: async (stage: string) => {
      const patch: Record<string, unknown> = { stage };
      if (stage === "WON") patch["won_at"] = new Date().toISOString();
      if (stage === "PROPOSAL") patch["proposal_sent_at"] = new Date().toISOString();
      const { error } = await supabase
        .from("opportunities")
        .update(patch as never)
        .eq("id", id);
      if (error) throw error;
      await supabase.from("activities").insert({
        related_type: "opportunity",
        related_id: id,
        activity_type: "STAGE_CHANGE",
        title: `Stage moved to ${labelize(stage)}`,
        actor_id: session?.userId ?? null,
      });
      await supabase.from("audit_events").insert({
        actor_id: session?.userId ?? null,
        actor_name: session?.fullName ?? null,
        action: "stage_changed",
        record_type: "opportunity",
        record_id: id,
        record_label: data?.record?.name ?? null,
        previous_value: data?.record?.stage ?? null,
        new_value: stage,
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["os-opportunity", id] });
      void qc.invalidateQueries({ queryKey: ["os-opportunities"] });
    },
  });

  const createProject = useMutation({
    mutationFn: async () => {
      const o = data?.record;
      if (!o) throw new Error("Opportunity missing");
      const { data: codes } = await supabase
        .from("projects")
        .select("project_code")
        .order("project_code", { ascending: false })
        .limit(1);
      const last = codes?.[0]?.project_code ?? "PR-2600";
      const next = `PR-${Number(last.replace("PR-", "")) + 1}`;
      const { data: created, error } = await supabase
        .from("projects")
        .insert({
          project_code: next,
          name: o.name,
          opportunity_id: o.id,
          contact_id: o.contact_id,
          company_id: o.company_id,
          relationship_id: o.relationship_id,
          lead_source: o.lead_source,
          property_address: o.property_address,
          city: o.city,
          contract_value: o.estimated_value,
          sales_rep_id: o.assigned_to,
          status: "PRECONSTRUCTION",
          current_phase: "Preconstruction",
          description: o.description,
        })
        .select("id, project_code")
        .single();
      if (error) throw error;
      const scopes = data?.scopes ?? [];
      if (scopes.length) {
        await supabase.from("project_scopes").insert(
          scopes.map((s, i) => ({
            project_id: created.id,
            project_type: s.project_type,
            label: s.label ?? labelize(s.project_type),
            value: s.value,
            notes: s.notes,
            sort_order: i,
            fields: {},
          })),
        );
      }
      await supabase.from("activities").insert({
        related_type: "project",
        related_id: created.id,
        activity_type: "PROJECT_CREATED",
        title: `Project created from ${o.opportunity_code}`,
        body: "Scope, value, owner and relationship attribution carried forward automatically.",
        actor_id: session?.userId ?? null,
      });
      return created;
    },
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ["os-projects"] });
      void qc.invalidateQueries({ queryKey: ["os-opportunity", id] });
      void navigate({ to: "/os/projects/$id", params: { id: created.id } });
    },
  });

  if (isLoading) return <OsEmpty message="Loading opportunity…" />;
  const o = data?.record;
  if (!o) return <OsEmpty message="Opportunity not found." />;

  const scopeTotal = (data?.scopes ?? []).reduce((s, x) => s + Number(x.value ?? 0), 0);

  return (
    <>
      <Link
        to="/os/opportunities"
        className="mb-4 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All opportunities
      </Link>

      <OsPageHeader
        eyebrow={`${o.opportunity_code} · ${o.lead_source ?? "Direct"}`}
        title={o.name}
        subtitle={[data?.companyName, data?.contactName, o.city].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <OsEditRecordButton table="opportunities" id={o.id} />
            <select
              value={o.stage}
              onChange={(e) => setStage.mutate(e.target.value)}
              className="rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] px-3 py-2 text-xs uppercase tracking-[0.12em] text-foreground"
            >
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {labelize(s)}
                </option>
              ))}
            </select>
            {o.stage !== "WON" && o.stage !== "LOST" ? (
              <button
                onClick={() => setStage.mutate("WON")}
                className="rounded-sm bg-accent px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground"
              >
                Mark won
              </button>
            ) : null}
          </div>
        }
      />

      {o.stage === "WON" ? (
        <OsCard className="mb-5 border-accent/50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <OsSectionTitle>Won · next step</OsSectionTitle>
              {data?.project ? (
                <p className="text-sm text-foreground">
                  Project{" "}
                  <Link
                    to="/os/projects/$id"
                    params={{ id: data.project.id }}
                    className="text-accent hover:underline"
                  >
                    {data.project.project_code} {data.project.name}
                  </Link>{" "}
                  was created from this deal.
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Create the project and every scope, value, owner and relationship carries forward
                  — nothing is re-entered.
                </p>
              )}
            </div>
            {!data?.project ? (
              <button
                disabled={creating || createProject.isPending}
                onClick={() => {
                  setCreating(true);
                  createProject.mutate();
                }}
                className="rounded-sm bg-accent px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent-foreground disabled:opacity-60"
              >
                {createProject.isPending ? "Creating…" : "Create project →"}
              </button>
            ) : null}
          </div>
        </OsCard>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Deal value
          </p>
          <p className="display mt-2 text-2xl leading-none text-accent">
            {money(Number(o.estimated_value ?? 0))}
          </p>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Stage
          </p>
          <div className="mt-2">
            <OsPill label={labelize(o.stage)} tone={o.stage === "WON" ? "good" : "accent"} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{o.probability}% probability</p>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Owner
          </p>
          <p className="mt-2 text-sm text-foreground">{data?.rep ?? "Unassigned"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Proposal sent {shortDate(o.proposal_sent_at)}
          </p>
        </OsCard>
        <OsCard className="p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Expected close
          </p>
          <p className="mt-2 text-sm text-foreground">{shortDate(o.expected_close_date)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {o.next_action ?? "No next action set"}
          </p>
        </OsCard>
      </div>

      <OsTabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "scope", label: "Scope" },
          { id: "activity", label: "Activity" },
          { id: "comms", label: "Communications" },
          { id: "tasks", label: "Tasks" },
          { id: "visuals", label: "Visualizations" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <OsCard className="lg:col-span-2">
            <OsSectionTitle>Description</OsSectionTitle>
            <p className="text-sm text-foreground">{o.description ?? "No description recorded."}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <OsField label="Property address" value={o.property_address ?? "—"} />
              <OsField label="City" value={o.city ?? "—"} />
              <OsField
                label="Scopes"
                value={(o.project_types ?? []).map(labelize).join(", ") || "—"}
              />
              <OsField label="Created" value={shortDate(o.created_at)} />
            </div>
          </OsCard>
          <div className="space-y-4">
            <OsCard>
              <OsSectionTitle>Attribution</OsSectionTitle>
              <div className="space-y-3">
                <OsField label="Lead source" value={o.lead_source ?? "—"} />
                <OsField
                  label="Originating lead"
                  value={
                    o.lead_id ? (
                      <Link
                        to="/os/leads/$id"
                        params={{ id: o.lead_id }}
                        className="text-accent hover:underline"
                      >
                        View lead
                      </Link>
                    ) : (
                      "—"
                    )
                  }
                />
                <OsField
                  label="Company"
                  value={
                    o.company_id ? (
                      <Link
                        to="/os/companies/$id"
                        params={{ id: o.company_id }}
                        className="text-accent hover:underline"
                      >
                        {data?.companyName}
                      </Link>
                    ) : (
                      "—"
                    )
                  }
                />
                <OsField
                  label="Contact"
                  value={
                    o.contact_id ? (
                      <Link
                        to="/os/contacts/$id"
                        params={{ id: o.contact_id }}
                        className="text-accent hover:underline"
                      >
                        {data?.contactName}
                      </Link>
                    ) : (
                      "—"
                    )
                  }
                />
              </div>
            </OsCard>
            {o.ai_summary ? (
              <OsCard className="border-accent/40">
                <OsSectionTitle>DPG intelligence</OsSectionTitle>
                <p className="text-sm text-foreground">{o.ai_summary}</p>
                <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  Generated from stored records
                </p>
              </OsCard>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "scope" ? (
        <OsCard className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--os-border)] text-left text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Notes</th>
                <th className="px-4 py-3 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {(data?.scopes ?? []).map((s) => (
                <tr key={s.id} className="border-b border-[var(--os-border)]">
                  <td className="px-4 py-3 text-foreground">
                    {s.label ?? labelize(s.project_type)}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{s.notes ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-foreground">
                    {money(Number(s.value ?? 0))}
                  </td>
                </tr>
              ))}
              <tr>
                <td
                  className="px-4 py-3 text-[10px] uppercase tracking-[0.14em] text-muted-foreground"
                  colSpan={2}
                >
                  Total
                </td>
                <td className="display px-4 py-3 text-right text-lg text-accent">
                  {money(scopeTotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </OsCard>
      ) : null}

      {tab === "activity" ? (
        <OsCard>
          {(data?.activities ?? []).length === 0 ? (
            <OsEmpty message="No activity recorded yet." />
          ) : (
            <ul className="space-y-4">
              {(data?.activities ?? []).map((a) => (
                <li key={a.id} className="border-l-2 border-accent/50 pl-4">
                  <p className="text-sm text-foreground">{a.title}</p>
                  {a.body ? <p className="mt-1 text-xs text-muted-foreground">{a.body}</p> : null}
                  <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                    {shortDate(a.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "comms" ? (
        <OsCard>
          {(data?.comms ?? []).length === 0 ? (
            <OsEmpty message="No communications logged on this deal." />
          ) : (
            <ul className="space-y-4">
              {(data?.comms ?? []).map((c) => (
                <li key={c.id} className="border-b border-[var(--os-border)] pb-3 last:border-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <OsPill label={labelize(c.comm_type)} />
                    <span className="text-xs text-muted-foreground">
                      {shortDate(c.occurred_at)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-foreground">{c.subject ?? "—"}</p>
                  {c.body ? <p className="mt-1 text-xs text-muted-foreground">{c.body}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </OsCard>
      ) : null}

      {tab === "tasks" ? (
        <OsCard>
          {(data?.tasks ?? []).length === 0 ? (
            <OsEmpty message="No tasks on this deal." />
          ) : (
            <ul className="space-y-3">
              {(data?.tasks ?? []).map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-3 border-b border-[var(--os-border)] pb-3 last:border-0"
                >
                  <div>
                    <p className="text-sm text-foreground">{t.title}</p>
                    <p className="text-xs text-muted-foreground">Due {shortDate(t.due_at)}</p>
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

      {tab === "visuals" ? (
        <OsCard>
          <OsSectionTitle>Visualizations</OsSectionTitle>
          <p className="text-sm text-muted-foreground">
            Concept versions, internal review and client approval tracking for this deal arrive with
            the visualization workflow. No rendering automation is part of version 1.
          </p>
        </OsCard>
      ) : null}
    </>
  );
}
