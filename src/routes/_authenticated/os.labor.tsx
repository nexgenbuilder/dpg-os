import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { toast } from "sonner";
import { OsActions, OsActionButton, OsConfirmAction } from "@/components/os/os-actions";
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

export const Route = createFileRoute("/_authenticated/os/labor")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Labor & subcontractors — DPG OS" }, { name: "robots", content: "noindex" }],
  }),
  component: LaborPage,
});

const TRADES = [
  "POOL",
  "ELECTRICAL",
  "PLUMBING",
  "MASONRY",
  "EXCAVATION",
  "CONCRETE",
  "LANDSCAPE",
  "FENCING",
  "HVAC",
  "OTHER",
];

function LaborPage() {
  const { data: catalog, isLoading, error, refetch } = useEstimatingCatalog(true);
  const { data: canWrite = false } = useCanWrite("estimating");

  const client = useQueryClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    table: "labor_classes" | "subcontractors";
    id: string;
    name: string;
    restore: boolean;
  } | null>(null);

  const [tab, setTab] = useState<"labor" | "subs">("labor");
  const [dialog, setDialog] = useState<null | "labor" | "sub" | "rate">(null);

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["estimating-catalog"] });
    client.invalidateQueries({ queryKey: ["labor-rates"] });
  };

  const [laborForm, setLaborForm] = useState({
    name: "",
    cost_method: "DAILY",
    default_rate: "0",
    default_unit_code: "DAY",
    default_burden_factor: "30",
    description: "",
  });
  const [subForm, setSubForm] = useState({
    name: "",
    trade: "",
    contact_name: "",
    phone: "",
    email: "",
    license_number: "",
    insurance_expires: "",
    notes: "",
  });
  const [rateForm, setRateForm] = useState({
    labor_class_id: "",
    rate: "0",
    unit_code: "DAY",
    cost_method: "DAILY",
    burden_factor: "30",
    notes: "",
  });

  const amount = (value: string, label: string) => {
    const number = Number(value);
    if (!value.trim() || !Number.isFinite(number) || number < 0)
      throw new Error(`${label} must be zero or greater.`);
    return number;
  };
  function openLabor(row?: Tables<"labor_classes">) {
    createLabor.reset();
    setEditId(row?.id ?? null);
    setLaborForm(
      row
        ? {
            name: row.name,
            cost_method: row.cost_method,
            default_rate: String(row.default_rate),
            default_unit_code: row.default_unit_code,
            default_burden_factor: String(Number(row.default_burden_factor) * 100),
            description: row.description ?? "",
          }
        : {
            name: "",
            cost_method: "DAILY",
            default_rate: "0",
            default_unit_code: catalog?.units.find((u) => u.code === "DAY")?.code ?? "DAY",
            default_burden_factor: "30",
            description: "",
          },
    );
    setDialog("labor");
  }
  function openSub(row?: Tables<"subcontractors">) {
    createSub.reset();
    setEditId(row?.id ?? null);
    setSubForm(
      row
        ? {
            name: row.name,
            trade: row.trades.join(", "),
            contact_name: row.contact_name ?? "",
            phone: row.phone ?? "",
            email: row.email ?? "",
            license_number: row.license_number ?? "",
            insurance_expires: row.insurance_expires ?? "",
            notes: row.notes ?? "",
          }
        : {
            name: "",
            trade: "",
            contact_name: "",
            phone: "",
            email: "",
            license_number: "",
            insurance_expires: "",
            notes: "",
          },
    );
    setDialog("sub");
  }
  function openRate(row?: Tables<"labor_classes">) {
    createRate.reset();
    setEditId(null);
    const current = row ? laborRateFor(row.id) : undefined;
    setRateForm({
      labor_class_id: row?.id ?? "",
      rate: String(current?.rate ?? row?.default_rate ?? 0),
      unit_code: current?.unit_code ?? row?.default_unit_code ?? "DAY",
      cost_method: current?.cost_method ?? row?.cost_method ?? "DAILY",
      burden_factor: String(
        Number(current?.burden_factor ?? row?.default_burden_factor ?? 0.3) * 100,
      ),
      notes: "",
    });
    setDialog("rate");
  }
  const changeStatus = useMutation({
    mutationFn: async () => {
      if (!pendingAction || !canWrite)
        throw new Error("You do not have permission to change this catalog.");
      const { table, id, restore } = pendingAction;
      const { error } =
        table === "labor_classes"
          ? await supabase
              .from("labor_classes")
              .update({ is_active: restore })
              .eq("id", id)
              .select("id")
              .single()
          : await supabase
              .from("subcontractors")
              .update({ status: restore ? "ACTIVE" : "INACTIVE" })
              .eq("id", id)
              .select("id")
              .single();
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(pendingAction?.restore ? "Record restored" : "Record archived");
      setPendingAction(null);
      refresh();
    },
  });
  function confirmStatus(
    table: "labor_classes" | "subcontractors",
    id: string,
    name: string,
    restore = false,
  ) {
    changeStatus.reset();
    setPendingAction({ table, id, name, restore });
  }
  const createLabor = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to edit labor classes.");
      if (!laborForm.name.trim()) throw new Error("Enter a labor class name.");
      // A new class carries its starting price in defaults. Later rate changes are versioned separately.
      const { error } = editId
        ? await supabase
            .from("labor_classes")
            .update({ name: laborForm.name.trim(), description: laborForm.description || null })
            .eq("id", editId)
            .select("id")
            .single()
        : await supabase
            .from("labor_classes")
            .insert({
              name: laborForm.name.trim(),
              description: laborForm.description || null,
              cost_method: laborForm.cost_method,
              default_rate: amount(laborForm.default_rate, "Rate"),
              default_unit_code: laborForm.default_unit_code,
              default_burden_factor: amount(laborForm.default_burden_factor, "Burden") / 100,
            })
            .select("id")
            .single();
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      toast.success("Labor class saved");
      refresh();
    },
  });

  const createRate = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to update labor rates.");
      if (!catalog?.laborClasses.some((row) => row.id === rateForm.labor_class_id && row.is_active))
        throw new Error("Choose an active labor class.");
      const { error } = await supabase.from("labor_rates").insert({
        labor_class_id: rateForm.labor_class_id,
        rate: amount(rateForm.rate, "Rate"),
        unit_code: rateForm.unit_code,
        cost_method: rateForm.cost_method,
        burden_factor: amount(rateForm.burden_factor, "Burden") / 100,
        notes: rateForm.notes || null,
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

  const createSub = useMutation({
    mutationFn: async () => {
      if (!canWrite) throw new Error("You do not have permission to edit subcontractors.");
      if (!subForm.name.trim()) throw new Error("Enter a subcontractor name.");
      const payload = {
        name: subForm.name.trim(),
        trades: subForm.trade
          .split(",")
          .map((trade) => trade.trim())
          .filter(Boolean),
        contact_name: subForm.contact_name || null,
        phone: subForm.phone || null,
        email: subForm.email || null,
        license_number: subForm.license_number || null,
        insurance_expires: subForm.insurance_expires || null,
        notes: subForm.notes || null,
      };
      const { error } = editId
        ? await supabase
            .from("subcontractors")
            .update(payload)
            .eq("id", editId)
            .select("id")
            .single()
        : await supabase.from("subcontractors").insert(payload).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => {
      setDialog(null);
      toast.success("Changes saved");
      refresh();
    },
  });

  const laborRateFor = (id: string) =>
    (catalog?.laborRates ?? []).find((r) => r.labor_class_id === id);
  const today = new Date().toISOString().slice(0, 10);

  const laborRows = (catalog?.laborClasses ?? []).filter(
    (row) => row.is_active !== archived && row.name.toLowerCase().includes(search.toLowerCase()),
  );
  const subRows = (catalog?.subcontractors ?? []).filter(
    (row) =>
      (row.status === "ACTIVE") !== archived &&
      `${row.name} ${row.trades.join(" ")} ${row.contact_name ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const rateMoney = (value: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
    }).format(value);

  return (
    <>
      <OsPageHeader
        eyebrow="Estimating"
        title="Labor management"
        subtitle="Manage crew rates, subcontractors, and their contact details."
        actions={
          <div className="flex gap-2">
            {tab === "labor" ? (
              <OsActionButton
                action="rate"
                disabled={!canWrite || isLoading}
                onClick={() => openRate()}
              >
                New rate
              </OsActionButton>
            ) : null}
            <OsActionButton
              action="add"
              variant="primary"
              disabled={!canWrite || isLoading}
              onClick={() => (tab === "labor" ? openLabor() : openSub())}
            >
              {tab === "labor" ? "Add labor class" : "Add subcontractor"}
            </OsActionButton>
          </div>
        }
      />

      {error ? (
        <OsCard>
          <p role="alert" className="text-sm text-destructive">
            Unable to load labor information.
          </p>
          <OsButton
            variant="ghost"
            onClick={() => {
              refetch();
              refresh();
            }}
          >
            Try again
          </OsButton>
        </OsCard>
      ) : null}
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <OsMetric
          label="Labor classes"
          value={String(catalog?.laborClasses.filter((row) => row.is_active).length ?? 0)}
        />
        <OsMetric
          label="Subcontractors"
          value={String(
            catalog?.subcontractors.filter((row) => row.status === "ACTIVE").length ?? 0,
          )}
        />
        <OsMetric
          label="Current labor rates"
          value={String(catalog?.laborRates.length ?? 0)}
          accent
        />
        <OsMetric
          label="Insurance expired"
          value={String(
            (catalog?.subcontractors ?? []).filter(
              (s) => s.status === "ACTIVE" && s.insurance_expires && s.insurance_expires < today,
            ).length,
          )}
        />
      </div>

      <OsTabs
        tabs={[
          { id: "labor", label: "Labor classes" },
          { id: "subs", label: "Subcontractors" },
        ]}
        active={tab}
        onChange={(id) => {
          setTab(id as "labor" | "subs");
          setSearch("");
          setArchived(false);
        }}
      />

      <OsCard className="mb-4">
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_200px]">
          <OsInput
            label={tab === "labor" ? "Find a labor class" : "Find a subcontractor"}
            placeholder="Search by name or trade"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <OsSelect
            label="Status"
            value={archived ? "archived" : "active"}
            onChange={(event) => setArchived(event.target.value === "archived")}
          >
            <option value="active">Active records</option>
            <option value="archived">Archived records</option>
          </OsSelect>
        </div>
      </OsCard>
      {isLoading ? <OsEmpty message="Loading labor information…" /> : null}
      {tab === "labor" ? (
        <OsCard>
          {laborRows.length === 0 ? (
            <OsEmpty message="No labor classes match this view." />
          ) : (
            <OsTable
              head={[
                "Labor class",
                "Method",
                "Current rate",
                "Unit",
                "Burden",
                "Loaded rate",
                "Actions",
              ]}
            >
              {laborRows.map((lc) => {
                const rate = laborRateFor(lc.id);
                const value = Number(rate?.rate ?? lc.default_rate);
                const burden = Number(rate?.burden_factor ?? lc.default_burden_factor);
                return (
                  <tr key={lc.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5 text-foreground">{lc.name}</td>
                    <td className="px-2 py-2.5">
                      <OsPill label={rate?.cost_method ?? lc.cost_method} />
                    </td>
                    <td className="px-2 py-2.5">{rateMoney(value)}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">
                      {rate?.unit_code ?? lc.default_unit_code}
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">
                      {(burden * 100).toFixed(0)}%
                    </td>
                    <td className="px-2 py-2.5 text-accent">{rateMoney(value * (1 + burden))}</td>
                    <td className="os-actions-cell">
                      <OsActions label={`${lc.name} actions`}>
                        {!archived ? (
                          <>
                            <OsActionButton
                              action="edit"
                              disabled={!canWrite}
                              aria-label={`Edit ${lc.name}`}
                              onClick={() => openLabor(lc)}
                            />
                            <OsActionButton
                              action="rate"
                              disabled={!canWrite}
                              aria-label={`Update rate for ${lc.name}`}
                              onClick={() => openRate(lc)}
                            />
                            <OsActionButton
                              action="archive"
                              disabled={!canWrite}
                              aria-label={`Archive ${lc.name}`}
                              onClick={() => confirmStatus("labor_classes", lc.id, lc.name)}
                            />
                          </>
                        ) : (
                          <OsActionButton
                            action="restore"
                            disabled={!canWrite}
                            onClick={() => confirmStatus("labor_classes", lc.id, lc.name, true)}
                          />
                        )}
                      </OsActions>
                    </td>
                  </tr>
                );
              })}
            </OsTable>
          )}
        </OsCard>
      ) : (
        <OsCard>
          {subRows.length === 0 ? (
            <OsEmpty message="No subcontractors match this view." />
          ) : (
            <OsTable
              head={[
                "Subcontractor",
                "Trades",
                "Contact",
                "Phone",
                "License",
                "Insurance",
                "Actions",
              ]}
            >
              {subRows.map((s) => {
                const expired = s.insurance_expires && s.insurance_expires < today;
                return (
                  <tr key={s.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5 text-foreground">{s.name}</td>
                    <td className="px-2 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {(s.trades ?? []).length
                          ? s.trades.map((t: string) => <OsPill key={t} label={t} />)
                          : "—"}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.contact_name ?? "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.phone ?? "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.license_number ?? "—"}</td>
                    <td
                      className={`px-2 py-2.5 ${expired ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      {s.insurance_expires ?? "—"}
                    </td>
                    <td className="os-actions-cell">
                      <OsActions label={`${s.name} actions`}>
                        {!archived ? (
                          <>
                            <OsActionButton
                              action="edit"
                              disabled={!canWrite}
                              aria-label={`Edit ${s.name}`}
                              onClick={() => openSub(s)}
                            />
                            <OsActionButton
                              action="archive"
                              disabled={!canWrite}
                              aria-label={`Archive ${s.name}`}
                              onClick={() => confirmStatus("subcontractors", s.id, s.name)}
                            />
                          </>
                        ) : (
                          <OsActionButton
                            action="restore"
                            disabled={!canWrite}
                            onClick={() => confirmStatus("subcontractors", s.id, s.name, true)}
                          />
                        )}
                      </OsActions>
                    </td>
                  </tr>
                );
              })}
            </OsTable>
          )}
        </OsCard>
      )}

      {dialog === "labor" ? (
        <OsDialog
          title={editId ? "Edit labor class" : "Add labor class"}
          onClose={() => {
            if (!createLabor.isPending && !createRate.isPending && !createSub.isPending)
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Name"
              value={laborForm.name}
              onChange={(e) => setLaborForm({ ...laborForm, name: e.target.value })}
            />
            {!editId ? (
              <>
                <OsSelect
                  label="Cost method"
                  value={laborForm.cost_method}
                  onChange={(e) =>
                    setLaborForm({
                      ...laborForm,
                      cost_method: e.target.value,
                      default_unit_code: e.target.value === "HOURLY" ? "HOUR" : "DAY",
                    })
                  }
                >
                  <option value="DAILY">Daily</option>
                  <option value="HOURLY">Hourly</option>
                </OsSelect>
                <OsInput
                  label="Rate"
                  type="number"
                  min="0"
                  step="0.01"
                  value={laborForm.default_rate}
                  onChange={(e) => setLaborForm({ ...laborForm, default_rate: e.target.value })}
                />
                <OsInput
                  label="Burden %"
                  type="number"
                  min="0"
                  step="1"
                  value={laborForm.default_burden_factor}
                  onChange={(e) =>
                    setLaborForm({ ...laborForm, default_burden_factor: e.target.value })
                  }
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                To change pricing, choose Update rate in the labor list.
              </p>
            )}
            <OsTextarea
              label="Description"
              value={laborForm.description}
              onChange={(e) => setLaborForm({ ...laborForm, description: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={createLabor.isPending || createRate.isPending || createSub.isPending}
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!canWrite || !laborForm.name.trim() || createLabor.isPending}
              onClick={() => createLabor.mutate()}
            >
              Save labor class
            </OsButton>
          </div>
          {createLabor.error ? (
            <p className="mt-3 text-sm text-destructive">{(createLabor.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}

      {dialog === "rate" ? (
        <OsDialog
          title="New labor rate"
          onClose={() => {
            if (!createLabor.isPending && !createRate.isPending && !createSub.isPending)
              setDialog(null);
          }}
        >
          <p className="mb-3 text-sm text-muted-foreground">
            Saving a new rate expires the previous one. Estimates already built keep the rate they
            were priced with.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect
              label="Labor class"
              value={rateForm.labor_class_id}
              onChange={(e) =>
                openRate(catalog?.laborClasses.find((lc) => lc.id === e.target.value))
              }
            >
              <option value="">Select class</option>
              {(catalog?.laborClasses ?? [])
                .filter((lc) => lc.is_active)
                .map((lc) => (
                  <option key={lc.id} value={lc.id}>
                    {lc.name}
                  </option>
                ))}
            </OsSelect>
            <OsSelect
              label="Cost method"
              value={rateForm.cost_method}
              onChange={(e) =>
                setRateForm({
                  ...rateForm,
                  cost_method: e.target.value,
                  unit_code: e.target.value === "HOURLY" ? "HOUR" : "DAY",
                })
              }
            >
              <option value="DAILY">Daily</option>
              <option value="HOURLY">Hourly</option>
            </OsSelect>
            <OsInput
              label="Rate"
              type="number"
              min="0"
              step="0.01"
              value={rateForm.rate}
              onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })}
            />
            <OsInput
              label="Burden %"
              type="number"
              min="0"
              step="1"
              value={rateForm.burden_factor}
              onChange={(e) => setRateForm({ ...rateForm, burden_factor: e.target.value })}
            />
            <OsTextarea
              label="Notes"
              value={rateForm.notes}
              onChange={(e) => setRateForm({ ...rateForm, notes: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={createLabor.isPending || createRate.isPending || createSub.isPending}
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!canWrite || !rateForm.labor_class_id || createRate.isPending}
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

      {dialog === "sub" ? (
        <OsDialog
          title={editId ? "Edit subcontractor" : "Add subcontractor"}
          onClose={() => {
            if (!createLabor.isPending && !createRate.isPending && !createSub.isPending)
              setDialog(null);
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput
              label="Name"
              value={subForm.name}
              onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
            />
            <OsInput
              label="Trades (separate with commas)"
              placeholder="Pools, plumbing, electrical"
              value={subForm.trade}
              onChange={(e) => setSubForm({ ...subForm, trade: e.target.value })}
            />
            <OsInput
              label="Contact name"
              value={subForm.contact_name}
              onChange={(e) => setSubForm({ ...subForm, contact_name: e.target.value })}
            />
            <OsInput
              label="Phone"
              value={subForm.phone}
              onChange={(e) => setSubForm({ ...subForm, phone: e.target.value })}
            />
            <OsInput
              label="Email"
              value={subForm.email}
              onChange={(e) => setSubForm({ ...subForm, email: e.target.value })}
            />
            <OsInput
              label="License number"
              value={subForm.license_number}
              onChange={(e) => setSubForm({ ...subForm, license_number: e.target.value })}
            />
            <OsInput
              label="Insurance expires"
              type="date"
              value={subForm.insurance_expires}
              onChange={(e) => setSubForm({ ...subForm, insurance_expires: e.target.value })}
            />
            <OsTextarea
              label="Notes"
              value={subForm.notes}
              onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })}
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton
              variant="ghost"
              disabled={createLabor.isPending || createRate.isPending || createSub.isPending}
              onClick={() => setDialog(null)}
            >
              Cancel
            </OsButton>
            <OsButton
              disabled={!canWrite || !subForm.name.trim() || createSub.isPending}
              onClick={() => createSub.mutate()}
            >
              Save subcontractor
            </OsButton>
          </div>
          {createSub.error ? (
            <p className="mt-3 text-sm text-destructive">{(createSub.error as Error).message}</p>
          ) : null}
        </OsDialog>
      ) : null}
      {pendingAction ? (
        <OsConfirmAction
          title={`${pendingAction.restore ? "Restore" : "Archive"} ${pendingAction.name}?`}
          description={
            pendingAction.restore
              ? "This record will be available for new work again."
              : "This record will be removed from new selections. Existing estimates, rates, and project history remain available."
          }
          confirmLabel={pendingAction.restore ? "Restore record" : "Archive record"}
          pending={changeStatus.isPending}
          error={changeStatus.error?.message}
          onConfirm={() => changeStatus.mutate()}
          onCancel={() => setPendingAction(null)}
        />
      ) : null}
    </>
  );
}
