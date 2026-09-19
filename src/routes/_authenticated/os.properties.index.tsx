import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { OsCard, OsEmpty, OsMetric, OsPageHeader, OsPill } from "@/components/os/os-ui";
import { OsButton, OsDialog, OsInput, OsSelect, OsTable, OsTextarea } from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/properties/")({
  head: () => ({ meta: [{ title: "Properties — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: PropertiesPage,
});

function useProperties() {
  return useQuery({
    queryKey: ["os-properties"],
    queryFn: async () => {
      const [props, contacts, companies, projects, opps] = await Promise.all([
        supabase.from("properties").select("*").eq("is_archived", false).order("created_at", { ascending: false }),
        supabase.from("contacts").select("id, first_name, last_name"),
        supabase.from("companies").select("id, name"),
        supabase.from("projects").select("id, property_id"),
        supabase.from("opportunities").select("id, property_id"),
      ]);
      const contactName = new Map((contacts.data ?? []).map((c) => [c.id, `${c.first_name} ${c.last_name}`]));
      return {
        contacts: contacts.data ?? [],
        companies: companies.data ?? [],
        rows: (props.data ?? []).map((p) => ({
          ...p,
          ownerName: p.owner_contact_id ? contactName.get(p.owner_contact_id) ?? null : null,
          projectCount: (projects.data ?? []).filter((x) => x.property_id === p.id).length,
          opportunityCount: (opps.data ?? []).filter((x) => x.property_id === p.id).length,
        })),
      };
    },
  });
}

function PropertiesPage() {
  const { data, isLoading } = useProperties();
  const { data: session } = useOsSession();
  const client = useQueryClient();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", address: "", city: "", state: "CA", postal_code: "", property_type: "RESIDENTIAL", owner_contact_id: "", notes: "", access_notes: "" });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("properties").insert({
        name: form.name || null,
        address: form.address,
        city: form.city || null,
        state: form.state || null,
        postal_code: form.postal_code || null,
        property_type: form.property_type,
        owner_contact_id: form.owner_contact_id || null,
        primary_contact_id: form.owner_contact_id || null,
        notes: form.notes || null,
        access_notes: form.access_notes || null,
        created_by: session?.userId ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setOpen(false);
      setForm({ name: "", address: "", city: "", state: "CA", postal_code: "", property_type: "RESIDENTIAL", owner_contact_id: "", notes: "", access_notes: "" });
      client.invalidateQueries({ queryKey: ["os-properties"] });
    },
  });

  const rows = (data?.rows ?? []).filter((p) =>
    `${p.name ?? ""} ${p.address} ${p.city ?? ""}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <>
      <OsPageHeader
        eyebrow="CRM"
        title="Properties"
        subtitle="Every job site DPG works on, independent of who owns it."
        actions={<OsButton onClick={() => setOpen(true)}>Add property</OsButton>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <OsMetric label="Properties" value={String(data?.rows.length ?? 0)} />
        <OsMetric label="With projects" value={String((data?.rows ?? []).filter((p) => p.projectCount > 0).length)} />
        <OsMetric label="With open opportunities" value={String((data?.rows ?? []).filter((p) => p.opportunityCount > 0).length)} accent />
      </div>

      <OsCard className="mb-4">
        <OsInput placeholder="Search address, city or name" value={query} onChange={(e) => setQuery(e.target.value)} />
      </OsCard>

      <OsCard>
        {isLoading ? (
          <OsEmpty message="Loading properties…" />
        ) : rows.length === 0 ? (
          <OsEmpty message="No properties yet. Add the first job site." />
        ) : (
          <OsTable head={["Address", "City", "Owner", "Type", "Opportunities", "Projects"]}>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                <td className="px-2 py-2.5">
                  <Link to="/os/properties/$id" params={{ id: p.id }} className="text-foreground hover:text-accent">
                    {p.name ? `${p.name} — ` : ""}
                    {p.address}
                  </Link>
                </td>
                <td className="px-2 py-2.5 text-muted-foreground">{p.city ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{p.ownerName ?? "—"}</td>
                <td className="px-2 py-2.5">
                  <OsPill label={p.property_type} />
                </td>
                <td className="px-2 py-2.5 text-muted-foreground">{p.opportunityCount}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{p.projectCount}</td>
              </tr>
            ))}
          </OsTable>
        )}
      </OsCard>

      {open ? (
        <OsDialog title="Add property" onClose={() => setOpen(false)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Property name (optional)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <OsSelect label="Type" value={form.property_type} onChange={(e) => setForm({ ...form, property_type: e.target.value })}>
              <option value="RESIDENTIAL">Residential</option>
              <option value="COMMERCIAL">Commercial</option>
              <option value="MULTI_FAMILY">Multi-family</option>
              <option value="HOA">HOA / Community</option>
            </OsSelect>
            <OsInput label="Street address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="sm:col-span-2" />
            <OsInput label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            <OsInput label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            <OsInput label="ZIP" value={form.postal_code} onChange={(e) => setForm({ ...form, postal_code: e.target.value })} />
            <OsSelect label="Property owner" value={form.owner_contact_id} onChange={(e) => setForm({ ...form, owner_contact_id: e.target.value })}>
              <option value="">Unassigned</option>
              {(data?.contacts ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name}
                </option>
              ))}
            </OsSelect>
            <OsTextarea label="Access notes" value={form.access_notes} onChange={(e) => setForm({ ...form, access_notes: e.target.value })} className="sm:col-span-2" />
            <OsTextarea label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </OsButton>
            <OsButton disabled={!form.address || create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? "Saving…" : "Save property"}
            </OsButton>
          </div>
          {create.error ? <p className="mt-3 text-sm text-destructive">{(create.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}
    </>
  );
}
