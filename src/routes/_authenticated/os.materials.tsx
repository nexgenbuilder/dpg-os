import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useEstimatingCatalog } from "@/lib/estimating/data";
import { money, OsCard, OsEmpty, OsMetric, OsPageHeader, OsPill, OsTabs } from "@/components/os/os-ui";
import { OsButton, OsDialog, OsInput, OsSelect, OsTable, OsTextarea } from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/materials")({
  head: () => ({ meta: [{ title: "Materials — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: MaterialsPage,
});

type Tab = "materials" | "vendors" | "rates";

function MaterialsPage() {
  const { data, isLoading } = useEstimatingCatalog();
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>("materials");
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [dialog, setDialog] = useState<null | "material" | "vendor" | "rate">(null);

  const refresh = () => client.invalidateQueries({ queryKey: ["estimating-catalog"] });

  const [material, setMaterial] = useState({ name: "", sku: "", material_class_id: "", default_unit_code: "EA", default_unit_cost: "0", default_waste_factor: "0", preferred_vendor_id: "", manufacturer: "", description: "" });
  const [vendor, setVendor] = useState({ name: "", phone: "", email: "", website: "", payment_terms: "", lead_time_days: "0", is_preferred: "false", notes: "" });
  const [rate, setRate] = useState({ material_id: "", vendor_id: "", cost_per_unit: "0", unit_code: "EA", notes: "" });

  const createMaterial = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("materials").insert({
        name: material.name,
        sku: material.sku || null,
        material_class_id: material.material_class_id || null,
        default_unit_code: material.default_unit_code,
        default_unit_cost: Number(material.default_unit_cost) || 0,
        default_waste_factor: (Number(material.default_waste_factor) || 0) / 100,
        preferred_vendor_id: material.preferred_vendor_id || null,
        manufacturer: material.manufacturer || null,
        description: material.description || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const createVendor = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("vendors").insert({
        name: vendor.name,
        phone: vendor.phone || null,
        email: vendor.email || null,
        website: vendor.website || null,
        payment_terms: vendor.payment_terms || null,
        lead_time_days: Number(vendor.lead_time_days) || null,
        is_preferred: vendor.is_preferred === "true",
        notes: vendor.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const createRate = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("vendor_material_rates").insert({
        material_id: rate.material_id,
        vendor_id: rate.vendor_id,
        cost_per_unit: Number(rate.cost_per_unit) || 0,
        unit_code: rate.unit_code,
        notes: rate.notes || null,
        is_current: true,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const classNames = useMemo(() => new Map((data?.materialClasses ?? []).map((c) => [c.id, c.name])), [data?.materialClasses]);
  const vendorNames = useMemo(() => new Map((data?.vendors ?? []).map((v) => [v.id, v.name])), [data?.vendors]);
  const materialNames = useMemo(() => new Map((data?.materials ?? []).map((m) => [m.id, m.name])), [data?.materials]);

  const materials = (data?.materials ?? []).filter(
    (m) =>
      `${m.name} ${m.sku ?? ""}`.toLowerCase().includes(query.toLowerCase()) &&
      (!classFilter || m.material_class_id === classFilter),
  );

  return (
    <>
      <OsPageHeader
        eyebrow="Estimating"
        title="Materials management"
        subtitle="The catalog that drives estimates — classes, vendors and current rates. Organised around what projects need, not warehouse stock."
        actions={
          <OsButton onClick={() => setDialog(tab === "vendors" ? "vendor" : tab === "rates" ? "rate" : "material")}>
            {tab === "vendors" ? "Add vendor" : tab === "rates" ? "Add rate" : "Add material"}
          </OsButton>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <OsMetric label="Materials" value={String(data?.materials.length ?? 0)} />
        <OsMetric label="Vendors" value={String(data?.vendors.length ?? 0)} />
        <OsMetric label="Current rates" value={String(data?.vendorRates.length ?? 0)} accent />
        <OsMetric label="Material classes" value={String(data?.materialClasses.length ?? 0)} />
      </div>

      <OsTabs
        tabs={[
          { id: "materials", label: "Materials" },
          { id: "vendors", label: "Vendors" },
          { id: "rates", label: "Vendor rates" },
        ]}
        active={tab}
        onChange={(id) => setTab(id as Tab)}
      />

      {tab === "materials" ? (
        <>
          <OsCard className="mb-4">
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <OsInput placeholder="Search material or SKU" value={query} onChange={(e) => setQuery(e.target.value)} />
              <OsSelect value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
                <option value="">All classes</option>
                {(data?.materialClasses ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </OsSelect>
            </div>
          </OsCard>
          <OsCard>
            {isLoading ? (
              <OsEmpty message="Loading catalog…" />
            ) : materials.length === 0 ? (
              <OsEmpty message="No materials match." />
            ) : (
              <OsTable head={["Material", "Class", "Unit", "Default cost", "Waste", "Preferred vendor", "On hand"]}>
                {materials.map((m) => (
                  <tr key={m.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5">
                      <span className="text-foreground">{m.name}</span>
                      {m.sku ? <span className="ml-2 text-xs text-muted-foreground">{m.sku}</span> : null}
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">{m.material_class_id ? classNames.get(m.material_class_id) ?? "—" : "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{m.default_unit_code}</td>
                    <td className="px-2 py-2.5">{money(Number(m.default_unit_cost))}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{(Number(m.default_waste_factor) * 100).toFixed(1)}%</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{m.preferred_vendor_id ? vendorNames.get(m.preferred_vendor_id) ?? "—" : "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{Number(m.quantity_on_hand ?? 0) || "—"}</td>
                  </tr>
                ))}
              </OsTable>
            )}
          </OsCard>
        </>
      ) : null}

      {tab === "vendors" ? (
        <OsCard>
          <OsTable head={["Vendor", "Preferred", "Phone", "Email", "Terms", "Lead time", "Rates"]}>
            {(data?.vendors ?? []).map((v) => (
              <tr key={v.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                <td className="px-2 py-2.5 text-foreground">{v.name}</td>
                <td className="px-2 py-2.5">{v.is_preferred ? <OsPill label="Preferred" tone="accent" /> : "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{v.phone ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{v.email ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{v.payment_terms ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{v.lead_time_days ? `${v.lead_time_days} days` : "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{(data?.vendorRates ?? []).filter((r) => r.vendor_id === v.id).length}</td>
              </tr>
            ))}
          </OsTable>
        </OsCard>
      ) : null}

      {tab === "rates" ? (
        <OsCard>
          <p className="mb-3 text-sm text-muted-foreground">
            Adding a new current rate automatically expires the previous one. Estimates keep a snapshot of the rate used at the time.
          </p>
          <OsTable head={["Material", "Vendor", "Cost per unit", "Unit", "Effective"]}>
            {(data?.vendorRates ?? []).map((r) => (
              <tr key={r.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                <td className="px-2 py-2.5 text-foreground">{materialNames.get(r.material_id) ?? "—"}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{vendorNames.get(r.vendor_id) ?? "—"}</td>
                <td className="px-2 py-2.5">{money(Number(r.cost_per_unit))}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{r.unit_code}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{r.effective_date?.slice(0, 10) ?? "—"}</td>
              </tr>
            ))}
          </OsTable>
        </OsCard>
      ) : null}

      {dialog === "material" ? (
        <OsDialog title="Add material" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Name" value={material.name} onChange={(e) => setMaterial({ ...material, name: e.target.value })} />
            <OsInput label="SKU" value={material.sku} onChange={(e) => setMaterial({ ...material, sku: e.target.value })} />
            <OsSelect label="Class" value={material.material_class_id} onChange={(e) => setMaterial({ ...material, material_class_id: e.target.value })}>
              <option value="">Unclassified</option>
              {(data?.materialClasses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </OsSelect>
            <OsSelect label="Unit" value={material.default_unit_code} onChange={(e) => setMaterial({ ...material, default_unit_code: e.target.value })}>
              {(data?.units ?? []).map((u) => <option key={u.code} value={u.code}>{u.code} — {u.name}</option>)}
            </OsSelect>
            <OsInput label="Default unit cost" type="number" step="0.01" value={material.default_unit_cost} onChange={(e) => setMaterial({ ...material, default_unit_cost: e.target.value })} />
            <OsInput label="Default waste %" type="number" step="0.1" value={material.default_waste_factor} onChange={(e) => setMaterial({ ...material, default_waste_factor: e.target.value })} />
            <OsSelect label="Preferred vendor" value={material.preferred_vendor_id} onChange={(e) => setMaterial({ ...material, preferred_vendor_id: e.target.value })}>
              <option value="">None</option>
              {(data?.vendors ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </OsSelect>
            <OsInput label="Manufacturer" value={material.manufacturer} onChange={(e) => setMaterial({ ...material, manufacturer: e.target.value })} />
            <OsTextarea label="Description" value={material.description} onChange={(e) => setMaterial({ ...material, description: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!material.name || createMaterial.isPending} onClick={() => createMaterial.mutate()}>Save material</OsButton>
          </div>
          {createMaterial.error ? <p className="mt-3 text-sm text-destructive">{(createMaterial.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog === "vendor" ? (
        <OsDialog title="Add vendor" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Name" value={vendor.name} onChange={(e) => setVendor({ ...vendor, name: e.target.value })} />
            <OsSelect label="Preferred vendor" value={vendor.is_preferred} onChange={(e) => setVendor({ ...vendor, is_preferred: e.target.value })}>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </OsSelect>
            <OsInput label="Phone" value={vendor.phone} onChange={(e) => setVendor({ ...vendor, phone: e.target.value })} />
            <OsInput label="Email" value={vendor.email} onChange={(e) => setVendor({ ...vendor, email: e.target.value })} />
            <OsInput label="Website" value={vendor.website} onChange={(e) => setVendor({ ...vendor, website: e.target.value })} />
            <OsInput label="Payment terms" value={vendor.payment_terms} onChange={(e) => setVendor({ ...vendor, payment_terms: e.target.value })} />
            <OsInput label="Lead time (days)" type="number" value={vendor.lead_time_days} onChange={(e) => setVendor({ ...vendor, lead_time_days: e.target.value })} />
            <OsTextarea label="Notes" value={vendor.notes} onChange={(e) => setVendor({ ...vendor, notes: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!vendor.name || createVendor.isPending} onClick={() => createVendor.mutate()}>Save vendor</OsButton>
          </div>
          {createVendor.error ? <p className="mt-3 text-sm text-destructive">{(createVendor.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog === "rate" ? (
        <OsDialog title="Add vendor rate" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect label="Material" value={rate.material_id} onChange={(e) => setRate({ ...rate, material_id: e.target.value })}>
              <option value="">Select material</option>
              {(data?.materials ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </OsSelect>
            <OsSelect label="Vendor" value={rate.vendor_id} onChange={(e) => setRate({ ...rate, vendor_id: e.target.value })}>
              <option value="">Select vendor</option>
              {(data?.vendors ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </OsSelect>
            <OsInput label="Cost per unit" type="number" step="0.01" value={rate.cost_per_unit} onChange={(e) => setRate({ ...rate, cost_per_unit: e.target.value })} />
            <OsSelect label="Unit" value={rate.unit_code} onChange={(e) => setRate({ ...rate, unit_code: e.target.value })}>
              {(data?.units ?? []).map((u) => <option key={u.code} value={u.code}>{u.code}</option>)}
            </OsSelect>
            <OsTextarea label="Notes" value={rate.notes} onChange={(e) => setRate({ ...rate, notes: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!rate.material_id || !rate.vendor_id || createRate.isPending} onClick={() => createRate.mutate()}>Save rate</OsButton>
          </div>
          {createRate.error ? <p className="mt-3 text-sm text-destructive">{(createRate.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}
    </>
  );
}
