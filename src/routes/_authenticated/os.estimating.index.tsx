import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { OsActions, OsActionLink } from "@/components/os/os-actions";
import { canProposal } from "@/components/os/estimate-version-history";
import { useCanWrite } from "@/lib/os-permissions";
import { useOsSession } from "@/lib/os-session";
import { nextEstimateCode } from "@/lib/estimating/data";
import { VERSION_STATUS_LABELS } from "@/lib/estimating/types";
import {
  money,
  OsCard,
  OsEmpty,
  OsMetric,
  OsPageHeader,
  OsPill,
  shortDate,
} from "@/components/os/os-ui";
import {
  OsButton,
  OsDialog,
  OsInput,
  OsSelect,
  OsTable,
  OsTextarea,
} from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/estimating/")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Estimates — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: EstimatingIndex,
});

function useEstimates() {
  return useQuery({
    queryKey: ["os-estimates"],
    queryFn: async () => {
      const [estimates, versions, opps, contacts, companies, properties] = await Promise.all([
        supabase
          .from("estimates")
          .select("*")
          .eq("is_archived", false)
          .order("created_at", { ascending: false }),
        supabase
          .from("estimate_versions")
          .select(
            "id, estimate_id, version_number, status, selling_price, projected_cost, projected_profit, projected_margin, created_at",
          ),
        supabase.from("opportunities").select("id, opportunity_code, name"),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("companies").select("id, name"),
        supabase.from("properties").select("id, address, city").eq("is_archived", false),
      ]);
      for (const result of [estimates, versions, opps, contacts, companies, properties]) {
        if (result.error) throw result.error;
      }
      const versionRows = versions.data ?? [];
      const contactName = new Map(
        (contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]),
      );
      const companyName = new Map((companies.data ?? []).map((c) => [c.id, c.name]));
      const propertyLabel = new Map(
        (properties.data ?? []).map((p) => [p.id, [p.address, p.city].filter(Boolean).join(", ")]),
      );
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
            clientName: e.contact_id
              ? (contactName.get(e.contact_id) ?? null)
              : e.company_id
                ? (companyName.get(e.company_id) ?? null)
                : null,
            propertyLabel: e.property_id ? (propertyLabel.get(e.property_id) ?? null) : null,
          };
        }),
      };
    },
  });
}

function EstimatingIndex() {
  const { data, isLoading, error, refetch } = useEstimates();
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const { data: canWrite = false } = useCanWrite("estimating");
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [showFinancials, setShowFinancials] = useState(false);
  const [form, setForm] = useState({
    name: "",
    opportunity_id: "",
    contact_id: "",
    company_id: "",
    property_id: "",
    description: "",
  });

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
  const matchingRows = rows.filter(
    (row) =>
      (status === "all" || row.latest?.status === status) &&
      [row.name, row.estimate_code, row.clientName, row.propertyLabel].some((value) =>
        value?.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );

  return (
    <>
      <OsPageHeader
        eyebrow="Estimating"
        title="Estimates"
        subtitle="Build a price, review the details, and prepare a proposal."
        actions={
          canWrite ? <OsButton onClick={() => setOpen(true)}>New estimate</OsButton> : undefined
        }
      />

      {data ? (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <OsMetric label="Estimates" value={String(rows.length)} />
          <OsMetric
            label="Drafts to finish"
            value={String(rows.filter((row) => row.latest?.status === "DRAFT").length)}
          />
          <OsMetric label="Latest quoted value" value={money(pipelineValue)} />
        </div>
      ) : null}

      <OsCard>
        <div className="mb-5 flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <OsInput
              label="Find an estimate"
              placeholder="Name, client, property, or estimate number"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="w-full sm:w-48">
            <OsSelect
              label="Status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              {Object.entries(VERSION_STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </OsSelect>
          </div>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="h-4 w-4 accent-accent"
              checked={showFinancials}
              onChange={(event) => setShowFinancials(event.target.checked)}
            />
            Show cost and margin
          </label>
        </div>
        {error ? (
          <div role="alert" className="py-6 text-sm">
            <p className="text-destructive">We couldn't load the estimates.</p>
            <OsButton variant="ghost" className="mt-3" onClick={() => refetch()}>
              Try again
            </OsButton>
          </div>
        ) : isLoading ? (
          <OsEmpty message="Loading estimates…" />
        ) : rows.length === 0 ? (
          <OsEmpty message="No estimates yet. Choose New estimate to start." />
        ) : matchingRows.length === 0 ? (
          <div className="py-6 text-center">
            <p className="mb-3 text-sm text-muted-foreground">No estimates match these filters.</p>
            <OsButton
              variant="ghost"
              onClick={() => {
                setSearch("");
                setStatus("all");
              }}
            >
              Clear filters
            </OsButton>
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-muted-foreground">
              {matchingRows.length} of {rows.length} estimates
            </p>
            <OsTable
              head={[
                "Estimate & client",
                "Status",
                "Quoted price",
                ...(showFinancials ? ["Projected cost", "Margin"] : []),
                "Created",
                "Actions",
              ]}
            >
              {matchingRows.map((estimate) => (
                <tr
                  key={estimate.id}
                  className="border-b border-[var(--os-border)]/50 last:border-0"
                >
                  <td className="px-2 py-4">
                    <Link
                      to="/os/estimating/$id"
                      params={{ id: estimate.id }}
                      className="font-medium text-foreground hover:text-accent"
                    >
                      {estimate.name}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {estimate.estimate_code} · {estimate.clientName ?? "Client not set"}
                    </p>
                    {estimate.propertyLabel ? (
                      <p className="mt-1 text-xs text-muted-foreground">{estimate.propertyLabel}</p>
                    ) : null}
                  </td>
                  <td className="px-2 py-4">
                    <OsPill
                      label={
                        VERSION_STATUS_LABELS[
                          (estimate.latest?.status ?? "DRAFT") as keyof typeof VERSION_STATUS_LABELS
                        ] ?? "Draft"
                      }
                      tone={
                        estimate.latest?.status === "ACCEPTED"
                          ? "good"
                          : estimate.latest?.status === "REJECTED"
                            ? "warn"
                            : "muted"
                      }
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Version {estimate.latest?.version_number ?? 1}
                    </p>
                  </td>
                  <td className="px-2 py-4 tabular-nums">
                    {money(Number(estimate.latest?.selling_price ?? 0))}
                  </td>
                  {showFinancials ? (
                    <>
                      <td className="px-2 py-4 tabular-nums">
                        {money(Number(estimate.latest?.projected_cost ?? 0))}
                      </td>
                      <td className="px-2 py-4 tabular-nums">
                        {Number(estimate.latest?.projected_margin ?? 0).toFixed(1)}%
                      </td>
                    </>
                  ) : null}
                  <td className="px-2 py-4 text-xs text-muted-foreground">
                    {shortDate(estimate.created_at)}
                  </td>
                  <td>
                    <OsActions label={`Actions for ${estimate.name}`}>
                      <OsActionLink to="/os/estimating/$id" params={{ id: estimate.id }}>
                        Open estimate
                      </OsActionLink>
                      {estimate.latest && canProposal(estimate.latest.status) ? (
                        <OsActionLink
                          to="/os/proposal/$versionId"
                          params={{ versionId: estimate.latest.id }}
                        >
                          View proposal
                        </OsActionLink>
                      ) : null}
                    </OsActions>
                  </td>
                </tr>
              ))}
            </OsTable>
          </>
        )}
      </OsCard>

      {open ? (
        <OsDialog title="New estimate" onClose={() => setOpen(false)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Estimate name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="sm:col-span-2"
            />
            <OsSelect
              label="Opportunity"
              value={form.opportunity_id}
              onChange={(e) => setForm({ ...form, opportunity_id: e.target.value })}
            >
              <option value="">None</option>
              {(data?.opportunities ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.opportunity_code} — {o.name}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Property"
              value={form.property_id}
              onChange={(e) => setForm({ ...form, property_id: e.target.value })}
            >
              <option value="">None</option>
              {(data?.properties ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.address}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Client contact"
              value={form.contact_id}
              onChange={(e) => setForm({ ...form, contact_id: e.target.value })}
            >
              <option value="">None</option>
              {(data?.contacts ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Client company"
              value={form.company_id}
              onChange={(e) => setForm({ ...form, company_id: e.target.value })}
            >
              <option value="">None</option>
              {(data?.companies ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </OsSelect>
            <OsTextarea
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </OsButton>
            <OsButton disabled={!form.name || create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? "Creating…" : "Create estimate"}
            </OsButton>
          </div>
          {create.error ? (
            <p className="mt-3 text-sm text-destructive">{(create.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}
    </>
  );
}
