import { CostWorkspace } from "@/components/os/cost-workspace";
import { useOsSession } from "@/lib/os-session";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { toast } from "sonner";
import { OsActionButton, OsActions, OsConfirmAction } from "@/components/os/os-actions";
import { useCanWrite } from "@/lib/os-permissions";
import type { Tables } from "@/integrations/supabase/types";

import { supabase } from "@/integrations/supabase/client";
import { useEstimatingCatalog } from "@/lib/estimating/data";
import {
  money,
  OsCard,
  OsEmpty,
  OsMetric,
  OsPageHeader,
  OsPill,
  OsTabs,
} from "@/components/os/os-ui";
import {
  OsButton,
  OsDialog,
  OsInput,
  OsSelect,
  OsTable,
  OsTextarea,
} from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/materials")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Materials — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: MaterialsPage,
});

type Tab = "history" | "materials" | "vendors" | "rates";

function MaterialsPage() {
  const {data: session} = useOsSession();
  const { data, isLoading, error, refetch } = useEstimatingCatalog(true);
  const { data: canWrite = false } = useCanWrite("estimating");
  const client = useQueryClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    table: "materials" | "vendors" | "vendor_material_rates";
    id: string;
    name: string;
    restore: boolean;
  } | null>(null);

  const [tab, setTab] = useState<Tab>("materials");
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [dialog, setDialog] = useState<null | "material" | "vendor" | "rate">(null);

  const refresh = () => client.invalidateQueries({ queryKey: ["estimating-catalog"] });

  const [material, setMaterial] = useState({
    name: "",
    sku: "",
    material_class_id: "",
    default_unit_code: "EA",
    default_unit_cost: "0",
    default_waste_factor: "0",
    preferred_vendor_id: "",
    manufacturer: "",
    description: "",
  });
  const [vendor, setVendor] = useState({
    name: "",
    phone: "",
    email: "",
    website: "",
    payment_terms: "",
    lead_time_days: "0",
    is_preferred: "false",
    notes: "",
  });
  const [rate, setRate] = useState({
    material_id: "",
    vendor_id: "",
    cost_per_unit: "0",
    unit_code: "EA",
    notes: "",
  });

  function openMaterial(row?: Tables<"materials">) {
    createMaterial.reset();
    setEditId(row?.id ?? null);
    setMaterial(
      row
        ? {
            name: row.name,
            sku: row.sku ?? "",
            material_class_id: row.material_class_id ?? "",
            default_unit_code: row.default_unit_code,
            default_unit_cost: String(row.default_unit_cost),
            default_waste_factor: String(Number(row.default_waste_factor) * 100),
            preferred_vendor_id: row.preferred_vendor_id ?? "",
            manufacturer: row.manufacturer ?? "",
            description: row.description ?? "",
          }
        : {
            name: "",
            sku: "",
            material_class_id: "",
            default_unit_code: data?.units[0]?.code ?? "EA",
            default_unit_cost: "0",
            default_waste_factor: "0",
            preferred_vendor_id: "",
            manufacturer: "",
            description: "",
          },
    );
    setDialog("material");
  }
  function openVendor(row?: Tables<"vendors">) {
    createVendor.reset();
    setEditId(row?.id ?? null);
    setVendor(
      row
        ? {
            name: row.name,
            phone: row.phone ?? "",
            email: row.email ?? "",
            website: row.website ?? "",
            payment_terms: row.payment_terms ?? "",
            lead_time_days: String(row.lead_time_days ?? 0),
            is_preferred: String(row.is_preferred),
            notes: row.notes ?? "",
          }
        : {
            name: "",
            phone: "",
            email: "",
            website: "",
            payment_terms: "",
            lead_time_days: "0",
            is_preferred: "false",
            notes: "",
          },
    );
    setDialog("vendor");
  }
  function openRate(row?: Tables<"vendor_material_rates">) {
    createRate.reset();
    setEditId(null);
    setRate(
      row
        ? {
            material_id: row.material_id,
            vendor_id: row.vendor_id,
            cost_per_unit: String(row.cost_per_unit),
            unit_code: row.unit_code,
            notes: row.notes ?? "",
          }
        : {
            material_id: "",
            vendor_id: "",
            cost_per_unit: "0",
            unit_code: data?.units[0]?.code ?? "EA",
            notes: "",
          },
    );
    setDialog("rate");
  }
  const changeStatus = useMutation({
    mutationFn: async () => {
      if (!pendingAction || !canWrite)
        throw new Error("You do not have permission to change this catalog.");
      const { table, id, restore } = pendingAction;
      const { error } =
        table === "vendor_material_rates"
          ? await supabase
              .from("vendor_material_rates")
              .update({ is_current: false })
              .eq("id", id)
              .select("id")
              .single()
          : table === "materials"
            ? await supabase
                .from("materials")
                .update({ is_active: restore })
                .eq("id", id)
                .select("id")
                .single()
            : await supabase
                .from("vendors")
                .update({ is_active: restore })
                .eq("id", id)
                .select("id")
                .single();
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(
        pendingAction?.restore
          ? "Record restored"
          : pendingAction?.table === "vendor_material_rates"
            ? "Rate retired"
            : "Record archived",
      );
      setPendingAction(null);
      refresh();
    },
  });
  function confirmStatus(
    table: "materials" | "vendors" | "vendor_material_rates",
    id: string,
    name: string,
    restore = false,
  ) {
    changeStatus.reset();
    setPendingAction({ table, id, name, restore });
  }
  const amount = (value: string, label: string) => {
    const number = Number(value);
    if (!value.trim() || !Number.isFinite(number) || number < 0)
      throw new Error(`${label} must be zero or greater.`);
    return number;
  };
  const unitMoney = (value: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
    }).format(value);

  const createMaterial = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to edit materials.");
      if (!material.name.trim()) throw new Error("Enter a material name.");
      const payload = {
        name: material.name.trim(),
        sku: material.sku || null,
        material_class_id: material.material_class_id || null,
        default_unit_code: material.default_unit_code,
        default_unit_cost: amount(material.default_unit_cost, "Unit cost"),
        default_waste_factor: amount(material.default_waste_factor, "Waste") / 100,
        preferred_vendor_id: material.preferred_vendor_id || null,
        manufacturer: material.manufacturer || null,
        description: material.description || null,
      };
      const { error } = editId
        ? await supabase.from("materials").update(payload).eq("id", editId).select("id").single()
        : await supabase.from("materials").insert(payload).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      toast.success("Changes saved");
      refresh();
    },
  });

  const createVendor = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to edit vendors.");
      if (!vendor.name.trim()) throw new Error("Enter a vendor name.");
      const payload = {
        name: vendor.name.trim(),
        phone: vendor.phone || null,
        email: vendor.email || null,
        website: vendor.website || null,
        payment_terms: vendor.payment_terms || null,
        lead_time_days: amount(vendor.lead_time_days, "Lead time"),
        is_preferred: vendor.is_preferred === "true",
        notes: vendor.notes || null,
      };
      const { error } = editId
        ? await supabase.from("vendors").update(payload).eq("id", editId).select("id").single()
        : await supabase.from("vendors").insert(payload).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      toast.success("Changes saved");
      refresh();
    },
  });

  const createRate = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to update rates.");
      if (
        !data?.materials.some((m) => m.id === rate.material_id && m.is_active) ||
        !data?.vendors.some((v) => v.id === rate.vendor_id && v.is_active)
      )
        throw new Error("Choose an active material and vendor.");
      const { error } = await supabase.from("vendor_material_rates").insert({
        material_id: rate.material_id,
        vendor_id: rate.vendor_id,
        cost_per_unit: amount(rate.cost_per_unit, "Rate"),
        unit_code: rate.unit_code,
        notes: rate.notes || null,
        is_current: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      toast.success("Changes saved");
      refresh();
    },
  });

  const classNames = useMemo(
    () => new Map((data?.materialClasses ?? []).map((c) => [c.id, c.name])),
    [data?.materialClasses],
  );
  const vendorNames = useMemo(
    () => new Map((data?.vendors ?? []).map((v) => [v.id, v.name])),
    [data?.vendors],
  );
  const materialNames = useMemo(
    () => new Map((data?.materials ?? []).map((m) => [m.id, m.name])),
    [data?.materials],
  );

  const materials = (data?.materials ?? []).filter(
    (m) =>
      m.is_active !== archived &&
      `${m.name} ${m.sku ?? ""}`.toLowerCase().includes(query.toLowerCase()) &&
      (!classFilter || m.material_class_id === classFilter),
  );

  return (
    <>
      <OsPageHeader
        eyebrow="Estimating"
        title="Materials management"
        subtitle="Manage materials, suppliers, and the rates used for new estimates."
        actions={tab !== "history" &&
          <OsActionButton
            action="add"
            variant="primary"
            disabled={!canWrite || isLoading || Boolean(error)}
            onClick={() =>
              tab === "vendors" ? openVendor() : tab === "rates" ? openRate() : openMaterial()
            }
          >
            {tab === "vendors" ? "Add vendor" : tab === "rates" ? "Add rate" : "Add material"}
          </OsActionButton>
        }
      />

      {error ? (
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            Unable to load the catalog.
          </p>
          <OsButton variant="ghost" onClick={() => refetch()}>
            Try again
          </OsButton>
        </OsCard>
      ) : null}
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <OsMetric
          label="Materials"
          value={String(data?.materials.filter((row) => row.is_active).length ?? 0)}
        />
        <OsMetric
          label="Vendors"
          value={String(data?.vendors.filter((row) => row.is_active).length ?? 0)}
        />
        <OsMetric label="Current rates" value={String(data?.vendorRates.length ?? 0)} accent />
        <OsMetric label="Material classes" value={String(data?.materialClasses.length ?? 0)} />
      </div>

      <OsTabs
        tabs={[
          { id: "materials", label: "Materials" },
          { id: "vendors", label: "Vendors" },
          { id: "rates", label: "Vendor rates" },
          ...(session?.isAdmin ? [{ id: "history", label: "Cost workspace" }] : []),
        ]}
        active={tab}
        onChange={(id) => {
          setTab(id as Tab);
          setQuery("");
          setArchived(false);
        }}
      />

      {tab === "history" ? (session?.isAdmin && <CostWorkspace key={session.userId} user={session.userId} owner={session.isOwner} vendors={vendorNames} materials={materialNames} />) : <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {tab === "rates"
            ? "Update a rate to keep pricing current."
            : "Use the action buttons to manage each record."}
        </p>
        {tab !== "rates" ? (
          <OsSelect
            aria-label="Record status"
            value={archived ? "archived" : "active"}
            onChange={(e) => setArchived(e.target.value === "archived")}
            className="w-40"
          >
            <option value="active">Active records</option>
            <option value="archived">Archived records</option>
          </OsSelect>
        ) : null}
      </div>}
      {tab === "materials" ? (
        <>
          <OsCard className="mb-4">
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <OsInput
                label="Find a material"
                placeholder="Search material or SKU"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <OsSelect
                label="Material class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
              >
                <option value="">All classes</option>
                {(data?.materialClasses ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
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
              <OsTable
                head={[
                  "Material",
                  "Class",
                  "Unit",
                  "Default cost",
                  "Waste",
                  "Preferred vendor",
                  "Actions",
                ]}
              >
                {materials.map((m) => (
                  <tr key={m.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5">
                      <span className="text-foreground">{m.name}</span>
                      {m.sku ? (
                        <span className="ml-2 text-xs text-muted-foreground">{m.sku}</span>
                      ) : null}
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">
                      {m.material_class_id ? (classNames.get(m.material_class_id) ?? "—") : "—"}
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">{m.default_unit_code}</td>
                    <td className="px-2 py-2.5">{unitMoney(Number(m.default_unit_cost))}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">
                      {(Number(m.default_waste_factor) * 100).toFixed(1)}%
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">
                      {m.preferred_vendor_id
                        ? (vendorNames.get(m.preferred_vendor_id) ?? "—")
                        : "—"}
                    </td>
                    <td className="os-actions-cell">
                      <OsActions label={`${m.name} actions`}>
                        {!archived ? (
                          <>
                            <OsActionButton
                              action="edit"
                              disabled={!canWrite}
                              aria-label={`Edit ${m.name}`}
                              onClick={() => openMaterial(m)}
                            />{" "}
                            <OsActionButton
                              action="archive"
                              disabled={!canWrite}
                              aria-label={`Archive ${m.name}`}
                              onClick={() => confirmStatus("materials", m.id, m.name)}
                            />
                          </>
                        ) : (
                          <OsActionButton
                            action="restore"
                            disabled={!canWrite}
                            aria-label={`Restore ${m.name}`}
                            onClick={() => confirmStatus("materials", m.id, m.name, true)}
                          />
                        )}
                      </OsActions>
                    </td>
                  </tr>
                ))}
              </OsTable>
            )}
          </OsCard>
        </>
      ) : null}

      {tab === "vendors" ? (
        <OsCard>
          {!isLoading && !(data?.vendors ?? []).some((v) => v.is_active !== archived) ? (
            <OsEmpty
              message={
                archived ? "No archived vendors." : "No vendors yet. Add a vendor to get started."
              }
            />
          ) : null}
          <OsTable
            head={["Vendor", "Preferred", "Phone", "Email", "Terms", "Lead time", "Actions"]}
          >
            {(data?.vendors ?? [])
              .filter((v) => v.is_active !== archived)
              .map((v) => (
                <tr key={v.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                  <td className="px-2 py-2.5 text-foreground">{v.name}</td>
                  <td className="px-2 py-2.5">
                    {v.is_preferred ? <OsPill label="Preferred" tone="accent" /> : "—"}
                  </td>
                  <td className="px-2 py-2.5 text-muted-foreground">{v.phone ?? "—"}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">{v.email ?? "—"}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">{v.payment_terms ?? "—"}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">
                    {v.lead_time_days ? `${v.lead_time_days} days` : "—"}
                  </td>
                  <td className="os-actions-cell">
                    <OsActions label={`${v.name} actions`}>
                      {!archived ? (
                        <>
                          <OsActionButton
                            action="edit"
                            disabled={!canWrite}
                            aria-label={`Edit ${v.name}`}
                            onClick={() => openVendor(v)}
                          />
                          <OsActionButton
                            action="archive"
                            disabled={!canWrite}
                            aria-label={`Archive ${v.name}`}
                            onClick={() => confirmStatus("vendors", v.id, v.name)}
                          />
                        </>
                      ) : (
                        <OsActionButton
                          action="restore"
                          disabled={!canWrite}
                          aria-label={`Restore ${v.name}`}
                          onClick={() => confirmStatus("vendors", v.id, v.name, true)}
                        />
                      )}
                    </OsActions>
                  </td>
                </tr>
              ))}
          </OsTable>
        </OsCard>
      ) : null}

      {tab === "rates" ? (
        <OsCard>
          <p className="mb-3 text-sm text-muted-foreground">
            Adding a new current rate automatically expires the previous one. Estimates keep a
            snapshot of the rate used at the time.
          </p>
          {!isLoading && !data?.vendorRates.length ? (
            <OsEmpty message="No current vendor rates. Add a rate to get started." />
          ) : null}
          <OsTable head={["Material", "Vendor", "Cost per unit", "Unit", "Effective", "Actions"]}>
            {(data?.vendorRates ?? []).map((r) => (
              <tr key={r.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                <td className="px-2 py-2.5 text-foreground">
                  {materialNames.get(r.material_id) ?? "—"}
                </td>
                <td className="px-2 py-2.5 text-muted-foreground">
                  {vendorNames.get(r.vendor_id) ?? "—"}
                </td>
                <td className="px-2 py-2.5">{unitMoney(Number(r.cost_per_unit))}</td>
                <td className="px-2 py-2.5 text-muted-foreground">{r.unit_code}</td>
                <td className="px-2 py-2.5 text-muted-foreground">
                  {r.effective_date?.slice(0, 10) ?? "—"}
                </td>
                <td className="os-actions-cell">
                  <OsActions label={`${materialNames.get(r.material_id)} rate actions`}>
                    <OsActionButton
                      action="rate"
                      disabled={
                        !canWrite ||
                        !data?.materials.some((m) => m.id === r.material_id && m.is_active) ||
                        !data?.vendors.some((v) => v.id === r.vendor_id && v.is_active)
                      }
                      onClick={() => openRate(r)}
                    />
                    <OsActionButton
                      action="archive"
                      disabled={!canWrite}
                      onClick={() =>
                        confirmStatus(
                          "vendor_material_rates",
                          r.id,
                          materialNames.get(r.material_id) ?? "Vendor rate",
                        )
                      }
                    >
                      Retire rate
                    </OsActionButton>
                  </OsActions>
                </td>
              </tr>
            ))}
          </OsTable>
        </OsCard>
      ) : null}

      {dialog === "material" ? (
        <OsDialog
          title={editId ? "Edit material" : "Add material"}
          onClose={() => {
            if (!createMaterial.isPending && !createVendor.isPending && !createRate.isPending)
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Name"
              value={material.name}
              onChange={(e) => setMaterial({ ...material, name: e.target.value })}
            />
            <OsInput
              label="SKU"
              value={material.sku}
              onChange={(e) => setMaterial({ ...material, sku: e.target.value })}
            />
            <OsSelect
              label="Class"
              value={material.material_class_id}
              onChange={(e) => setMaterial({ ...material, material_class_id: e.target.value })}
            >
              <option value="">Unclassified</option>
              {(data?.materialClasses ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </OsSelect>
            <OsSelect
              label="Unit"
              value={material.default_unit_code}
              onChange={(e) => setMaterial({ ...material, default_unit_code: e.target.value })}
            >
              {(data?.units ?? []).map((u) => (
                <option key={u.code} value={u.code}>
                  {u.code} — {u.name}
                </option>
              ))}
            </OsSelect>
            <OsInput
              label="Default unit cost"
              type="number"
              min="0"
              step="0.01"
              value={material.default_unit_cost}
              onChange={(e) => setMaterial({ ...material, default_unit_cost: e.target.value })}
            />
            <OsInput
              label="Default waste %"
              type="number"
              min="0"
              step="0.1"
              value={material.default_waste_factor}
              onChange={(e) => setMaterial({ ...material, default_waste_factor: e.target.value })}
            />
            <OsSelect
              label="Preferred vendor"
              value={material.preferred_vendor_id}
              onChange={(e) => setMaterial({ ...material, preferred_vendor_id: e.target.value })}
            >
              <option value="">None</option>
              {(data?.vendors ?? [])
                .filter(
                  (v) =>
                    v.is_active || (dialog === "material" && v.id === material.preferred_vendor_id),
                )
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </OsSelect>
            <OsInput
              label="Manufacturer"
              value={material.manufacturer}
              onChange={(e) => setMaterial({ ...material, manufacturer: e.target.value })}
            />
            <OsTextarea
              label="Description"
              value={material.description}
              onChange={(e) => setMaterial({ ...material, description: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={createMaterial.isPending || createVendor.isPending || createRate.isPending}
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!canWrite || !material.name.trim() || createMaterial.isPending}
              onClick={() => createMaterial.mutate()}
            >
              Save material
            </OsButton>
          </div>
          {createMaterial.error ? (
            <p className="mt-3 text-sm text-destructive">
              {(createMaterial.error as Error).message}
            </p>
          ) : null}
        </OsDialog>
      ) : null}

      {dialog === "vendor" ? (
        <OsDialog
          title={editId ? "Edit vendor" : "Add vendor"}
          onClose={() => {
            if (!createMaterial.isPending && !createVendor.isPending && !createRate.isPending)
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Name"
              value={vendor.name}
              onChange={(e) => setVendor({ ...vendor, name: e.target.value })}
            />
            <OsSelect
              label="Preferred vendor"
              value={vendor.is_preferred}
              onChange={(e) => setVendor({ ...vendor, is_preferred: e.target.value })}
            >
              <option value="false">No</option>
              <option value="true">Yes</option>
            </OsSelect>
            <OsInput
              label="Phone"
              value={vendor.phone}
              onChange={(e) => setVendor({ ...vendor, phone: e.target.value })}
            />
            <OsInput
              label="Email"
              value={vendor.email}
              onChange={(e) => setVendor({ ...vendor, email: e.target.value })}
            />
            <OsInput
              label="Website"
              value={vendor.website}
              onChange={(e) => setVendor({ ...vendor, website: e.target.value })}
            />
            <OsInput
              label="Payment terms"
              value={vendor.payment_terms}
              onChange={(e) => setVendor({ ...vendor, payment_terms: e.target.value })}
            />
            <OsInput
              label="Lead time (days)"
              type="number"
              min="0"
              value={vendor.lead_time_days}
              onChange={(e) => setVendor({ ...vendor, lead_time_days: e.target.value })}
            />
            <OsTextarea
              label="Notes"
              value={vendor.notes}
              onChange={(e) => setVendor({ ...vendor, notes: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={createMaterial.isPending || createVendor.isPending || createRate.isPending}
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!canWrite || !vendor.name.trim() || createVendor.isPending}
              onClick={() => createVendor.mutate()}
            >
              Save vendor
            </OsButton>
          </div>
          {createVendor.error ? (
            <p className="mt-3 text-sm text-destructive">{(createVendor.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}

      {dialog === "rate" ? (
        <OsDialog
          title="Add vendor rate"
          onClose={() => {
            if (!createMaterial.isPending && !createVendor.isPending && !createRate.isPending)
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect
              label="Material"
              value={rate.material_id}
              onChange={(e) =>
                setRate({
                  ...rate,
                  material_id: e.target.value,
                  unit_code:
                    data?.materials.find((m) => m.id === e.target.value)?.default_unit_code ??
                    rate.unit_code,
                })
              }
            >
              <option value="">Select material</option>
              {(data?.materials ?? [])
                .filter((m) => m.is_active)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </OsSelect>
            <OsSelect
              label="Vendor"
              value={rate.vendor_id}
              onChange={(e) => setRate({ ...rate, vendor_id: e.target.value })}
            >
              <option value="">Select vendor</option>
              {(data?.vendors ?? [])
                .filter((v) => v.is_active)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </OsSelect>
            <OsInput
              label="Cost per unit"
              type="number"
              min="0"
              step="0.01"
              value={rate.cost_per_unit}
              onChange={(e) => setRate({ ...rate, cost_per_unit: e.target.value })}
            />
            <OsSelect
              label="Unit"
              value={rate.unit_code}
              onChange={(e) => setRate({ ...rate, unit_code: e.target.value })}
            >
              {(data?.units ?? []).map((u) => (
                <option key={u.code} value={u.code}>
                  {u.code}
                </option>
              ))}
            </OsSelect>
            <OsTextarea
              label="Notes"
              value={rate.notes}
              onChange={(e) => setRate({ ...rate, notes: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={createMaterial.isPending || createVendor.isPending || createRate.isPending}
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!canWrite || !rate.material_id || !rate.vendor_id || createRate.isPending}
              onClick={() => createRate.mutate()}
            >
              Save rate
            </OsButton>
          </div>
          {createRate.error ? (
            <p className="mt-3 text-sm text-destructive">{(createRate.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}
      {pendingAction ? (
        <OsConfirmAction
          title={`${pendingAction.restore ? "Restore" : pendingAction.table === "vendor_material_rates" ? "Retire rate for" : "Archive"} ${pendingAction.name}?`}
          description={
            pendingAction.restore
              ? "This record will be available for new estimates again."
              : "This removes it from future selection. Existing estimates and captured costs stay unchanged."
          }
          confirmLabel={
            pendingAction.restore
              ? "Restore record"
              : pendingAction.table === "vendor_material_rates"
                ? "Retire rate"
                : "Archive record"
          }
          pending={changeStatus.isPending}
          error={changeStatus.error?.message}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => changeStatus.mutate()}
        />
      ) : null}
    </>
  );
}