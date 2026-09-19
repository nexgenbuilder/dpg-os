import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { nextEstimateCode } from "@/lib/estimating/data";
import { VERSION_STATUS_LABELS } from "@/lib/estimating/types";
import { money, OsCard, OsEmpty, OsMetric, OsPageHeader, OsPill, shortDate } from "@/components/os/os-ui";
import { OsButton, OsDialog, OsInput, OsSelect, OsTable, OsTextarea } from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/estimating/")({
  head: () => ({ meta: [{ title: "Bid development — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: EstimatingIndex,
});

function useEstimates() {
  return useQuery({
    queryKey: ["os-estimates"],
    queryFn: async () => {
      const [estimates, versions, opps, contacts, companies, properties] = await Promise.all([
        supabase.from("estimates").select("*").eq("is_archived", false).order("created_at", { ascending: false }),
        supabase.from("estimate_versions").select("id, estimate_id, version_number, status, selling_price, projected_cost, projected_profit, projected_margin, created_at"),
        supabase.from("opportunities").select("id, opportunity_code, name"),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("companies").select("id, name"),
        supabase.from("properties").select("id, address, city"),
      ]);
      const versionRows = versions.data ?? [];
      const contactName = new Map((contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]));
      const companyName = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
      const propertyLabel = new Map((properties.data ?? []).map((p) => [p.id, [p.address, p.city].filter(Boolean).join(", ")]));
      return {
        opportunities: opps.data ?? [],
        contacts: contacts.data ?? [],
        companies: companies.data ?? [],
        properties: properties.data ?? [],
        rows: (estimates.data ?? []).map((e) => {
          const own = versionRows
            .filter((v) => v.estimate_id === e.id)
            .sort((a, b) => b.version_number - a.version_number);
          return {
            ...e,
            latest: own[0] ?? null,
            versionCount: own.length,
            clientName: e.contact_id ? contactName.get(e.contact_id) ?? null : e.company_id ? companyName.get(e.company_id) ?? null : null,
            propertyLabel: e.property_id ? propertyLabel.get(e.property_id) ?? null : null,
          };
        }),
      };
    },
  });
}

function EstimatingIndex() {
  const { data, isLoading } = useEstimates();
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", opportunity_id: "", contact_id: "", company_id: "", property_id: "", description: "" });

  const create = useMutation({
    mutationFn: async () => {
      const code = await nextEstimateCode();
      const { data: estimate, error } = await supabase
        .from("estimates")
        .insert({
          estimate_code: code,
          name: form.name,
          opportunity_id: form.opportunity_id || null,
          contact_id: form.contact_id || null,
          company_id: form.company_id || null,
          property_id: form.property_id || null,
          description: form.description || null,
          created_by: session?.userId ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      const { error: versionError } = await supabase.from("estimate_versions").insert({
        estimate_id: estimate.id,
        version_number: 1,
        status: "DRAFT",
        created_by: session?.userId ?? null,
      });
      if (versionError) throw versionError;
      return estimate.id;
    },
    onSuccess: (id) => {
      setOpen(false);
      client.invalidateQueries({ queryKey: ["os-estimates"] });
      navigate({ to: "/os/estimating/$id", params: { id } });
    },
  });

  const rows = data?.rows ?? [];
  const pipelineValue = rows.reduce((sum, r) => sum + Number(r.latest?.selling_price ?? 0), 0);
  const avgMargin = rows.length
    ? rows.reduce((sum, r) => sum + Number(r.latest?.projected_margin ?? 0), 0) / rows.length
    : 0;

  return (
    <>
      <OsPageHeader
        eyebrow="Estimating"
        title="Bid development"
        subtitle="Build scopes, price them from live rates, and control every version of the number DPG puts in front of a client."
        actions={<OsButton onClick={() => setOpen(true)}>New estimate</OsButton>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <OsMetric label="Estimates" value={String(rows.length)} />
        <OsMetric label="In draft" value={String(rows.filter((r) => r.latest?.status === "DRAFT").length)} />
        <OsMetric label="Proposed value" value={money(pipelineValue)} accent />
        <OsMetric label="Average margin" value={`${avgMargin.toFixed(1)}%`} />
      </div>

      <OsCard>
        {isLoading ? (
          <OsEmpty message="Loading estimates…" />
        ) : rows.length === 0 ? (
          <OsEmpty message="No estimates yet. Start bid development on an opportunity." />
        ) : (
          <OsTable head={["Estimate", "Client", "Property", "Version", "Status", "Cost", "Price", "Margin", "Created"]}>
            {rows.map((e) => (
              <tr key={e.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                <td className="px-2 py-2.5">
                  <Link to="/os/estimating/$id" params={{ id: e.id }} className="text-foreground hover:text-accent">
                    {e.estimate_code} — {e.name}
                  </Link>
                </td>
                <td className="px-2 py-2.5 text-muted-foreground">{e.clientName ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{e.propertyLabel ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">v{e.latest?.version_number ?? 1} of {e.versionCount}</td>
                <td className="px-2 py-2.5">
                  <OsPill
                    label={VERSION_STATUS_LABELS[(e.latest?.status ?? "DRAFT") as keyof typeof VERSION_STATUS_LABELS] ?? "Draft"}
                    tone={e.latest?.status === "ACCEPTED" ? "good" : e.latest?.status === "REJECTED" ? "warn" : "muted"}
                  />
                </td>
                <td className="px-2 py-2.5">{money(Number(e.latest?.projected_cost ?? 0))}</td>
                <td className="px-2 py-2.5">{money(Number(e.latest?.selling_price ?? 0))}</td>
                <td className="px-2 py-2.5 text-accent">{Number(e.latest?.projected_margin ?? 0).toFixed(1)}%</td>
                <td className="px-2 py-2.5 text-muted-foreground">{shortDate(e.created_at)}</td>
              </tr>
            ))}
          </OsTable>
        )}
      </OsCard>

      {open ? (
        <OsDialog title="New estimate" onClose={() => setOpen(false)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Estimate name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sm:col-span-2" />
            <OsSelect label="Opportunity" value={form.opportunity_id} onChange={(e) => setForm({ ...form, opportunity_id: e.target.value })}>
              <option value="">None</option>
              {(data?.opportunities ?? []).map((o) => <option key={o.id} value={o.id}>{o.opportunity_code} — {o.name}</option>)}
            </OsSelect>
            <OsSelect label="Property" value={form.property_id} onChange={(e) => setForm({ ...form, property_id: e.target.value })}>
              <option value="">None</option>
              {(data?.properties ?? []).map((p) => <option key={p.id} value={p.id}>{p.address}</option>)}
            </OsSelect>
            <OsSelect label="Client contact" value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}>
              <option value="">None</option>
              {(data?.contacts ?? []).map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}
            </OsSelect>
            <OsSelect label="Client company" value={form.company_id} onChange={(e) => setForm({ ...form, company_id: e.target.value })}>
              <option value="">None</option>
              {(data?.companies ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </OsSelect>
            <OsTextarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setOpen(false)}>Cancel</OsButton>
            <OsButton disabled={!form.name || create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? "Creating…" : "Create estimate"}
            </OsButton>
          </div>
          {create.error ? <p className="mt-3 text-sm text-destructive">{(create.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}
    </>
  );
}
