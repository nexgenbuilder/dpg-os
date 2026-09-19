import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useEstimatingCatalog } from "@/lib/estimating/data";
import { money, OsCard, OsEmpty, OsMetric, OsPageHeader, OsPill, OsTabs } from "@/components/os/os-ui";
import { OsButton, OsDialog, OsInput, OsSelect, OsTable, OsTextarea } from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/labor")({
  head: () => ({ meta: [{ title: "Labor & subcontractors — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: LaborPage,
});

function useRates() {
  return useQuery({
    queryKey: ["labor-rates"],
    queryFn: async () => {
      const [laborRates, subRates] = await Promise.all([
        supabase.from("labor_rates").select("*").eq("is_current", true),
        supabase.from("subcontractor_rates").select("*").eq("is_current", true),
      ]);
      return { laborRates: laborRates.data ?? [], subRates: subRates.data ?? [] };
    },
  });
}

function LaborPage() {
  const { data: catalog } = useEstimatingCatalog();
  const { data: rates } = useRates();
  const client = useQueryClient();
  const [tab, setTab] = useState<"labor" | "subs">("labor");
  const [dialog, setDialog] = useState<null | "labor" | "sub">(null);

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["estimating-catalog"] });
    client.invalidateQueries({ queryKey: ["labor-rates"] });
  };

  const [laborForm, setLaborForm] = useState({ name: "", code: "", base_hourly_rate: "0", burden_factor: "30", default_daily_hours: "8", description: "" });
  const [subForm, setSubForm] = useState({ name: "", trade: "", contact_name: "", phone: "", email: "", license_number: "", insurance_expires_at: "", notes: "" });

  const createLabor = useMutation({
    mutationFn: async () => {
      const { data: inserted, error } = await supabase
        .from("labor_classes")
        .insert({
          name: laborForm.name,
          code: laborForm.code || laborForm.name.toUpperCase().replace(/\s+/g, "_").slice(0, 20),
          burden_factor: Number(laborForm.burden_factor) / 100 || 0,
          default_daily_hours: Number(laborForm.default_daily_hours) || 8,
          description: laborForm.description || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      const { error: rateError } = await supabase.from("labor_rates").insert({
        labor_class_id: inserted.id,
        hourly_rate: Number(laborForm.base_hourly_rate) || 0,
        daily_rate: (Number(laborForm.base_hourly_rate) || 0) * (Number(laborForm.default_daily_hours) || 8),
        is_current: true,
      });
      if (rateError) throw rateError;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const createSub = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("subcontractors").insert({
        name: subForm.name,
        trade: subForm.trade || null,
        contact_name: subForm.contact_name || null,
        phone: subForm.phone || null,
        email: subForm.email || null,
        license_number: subForm.license_number || null,
        insurance_expires_at: subForm.insurance_expires_at || null,
        notes: subForm.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const laborRateFor = (id: string) => (rates?.laborRates ?? []).find((r) => r.labor_class_id === id);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <OsPageHeader
        eyebrow="Estimating"
        title="Labor & subcontractors"
        subtitle="Self-perform crews and the trades DPG subcontracts — kept separate, priced separately."
        actions={<OsButton onClick={() => setDialog(tab === "labor" ? "labor" : "sub")}>{tab === "labor" ? "Add labor class" : "Add subcontractor"}</OsButton>}
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <OsMetric label="Labor classes" value={String(catalog?.laborClasses.length ?? 0)} />
        <OsMetric label="Subcontractors" value={String(catalog?.subcontractors.length ?? 0)} />
        <OsMetric label="Current labor rates" value={String(rates?.laborRates.length ?? 0)} accent />
        <OsMetric
          label="Insurance expiring"
          value={String((catalog?.subcontractors ?? []).filter((s) => s.insurance_expires_at && s.insurance_expires_at <= today).length)}
        />
      </div>

      <OsTabs
        tabs={[{ id: "labor", label: "Labor classes" }, { id: "subs", label: "Subcontractors" }]}
        active={tab}
        onChange={(id) => setTab(id as "labor" | "subs")}
      />

      {tab === "labor" ? (
        <OsCard className="mt-4">
          {(catalog?.laborClasses ?? []).length === 0 ? (
            <OsEmpty message="No labor classes yet." />
          ) : (
            <OsTable head={["Labor class", "Code", "Hourly rate", "Daily rate", "Burden", "Loaded daily cost"]}>
              {(catalog?.laborClasses ?? []).map((lc) => {
                const rate = laborRateFor(lc.id);
                const daily = Number(rate?.daily_rate ?? 0);
                return (
                  <tr key={lc.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5 text-foreground">{lc.name}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{lc.code}</td>
                    <td className="px-2 py-2.5">{money(Number(rate?.hourly_rate ?? 0))}</td>
                    <td className="px-2 py-2.5">{money(daily)}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{(Number(lc.burden_factor) * 100).toFixed(0)}%</td>
                    <td className="px-2 py-2.5 text-accent">{money(daily * (1 + Number(lc.burden_factor)))}</td>
                  </tr>
                );
              })}
            </OsTable>
          )}
        </OsCard>
      ) : (
        <OsCard className="mt-4">
          {(catalog?.subcontractors ?? []).length === 0 ? (
            <OsEmpty message="No subcontractors yet." />
          ) : (
            <OsTable head={["Subcontractor", "Trade", "Contact", "Phone", "License", "Insurance"]}>
              {(catalog?.subcontractors ?? []).map((s) => {
                const expired = s.insurance_expires_at && s.insurance_expires_at <= today;
                return (
                  <tr key={s.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5 text-foreground">{s.name}</td>
                    <td className="px-2 py-2.5"><OsPill label={s.trade ?? "GENERAL"} /></td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.contact_name ?? "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.phone ?? "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.license_number ?? "—"}</td>
                    <td className={`px-2 py-2.5 ${expired ? "text-destructive" : "text-muted-foreground"}`}>
                      {s.insurance_expires_at ?? "—"}
                    </td>
                  </tr>
                );
              })}
            </OsTable>
          )}
        </OsCard>
      )}

      {dialog === "labor" ? (
        <OsDialog title="Add labor class" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Name" value={laborForm.name} onChange={(e) => setLaborForm({ ...laborForm, name: e.target.value })} />
            <OsInput label="Code" value={laborForm.code} onChange={(e) => setLaborForm({ ...laborForm, code: e.target.value })} />
            <OsInput label="Hourly rate" type="number" step="0.01" value={laborForm.base_hourly_rate} onChange={(e) => setLaborForm({ ...laborForm, base_hourly_rate: e.target.value })} />
            <OsInput label="Burden %" type="number" step="1" value={laborForm.burden_factor} onChange={(e) => setLaborForm({ ...laborForm, burden_factor: e.target.value })} />
            <OsInput label="Daily hours" type="number" step="0.5" value={laborForm.default_daily_hours} onChange={(e) => setLaborForm({ ...laborForm, default_daily_hours: e.target.value })} />
            <OsTextarea label="Description" value={laborForm.description} onChange={(e) => setLaborForm({ ...laborForm, description: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!laborForm.name || createLabor.isPending} onClick={() => createLabor.mutate()}>Save</OsButton>
          </div>
          {createLabor.error ? <p className="mt-3 text-sm text-destructive">{(createLabor.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog === "sub" ? (
        <OsDialog title="Add subcontractor" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Name" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} />
            <OsSelect label="Trade" value={subForm.trade} onChange={(e) => setSubForm({ ...subForm, trade: e.target.value })}>
              <option value="">Select trade</option>
              {["POOL", "ELECTRICAL", "PLUMBING", "MASONRY", "EXCAVATION", "CONCRETE", "LANDSCAPE", "FENCING", "HVAC", "OTHER"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </OsSelect>
            <OsInput label="Contact name" value={subForm.contact_name} onChange={(e) => setSubForm({ ...subForm, contact_name: e.target.value })} />
            <OsInput label="Phone" value={subForm.phone} onChange={(e) => setSubForm({ ...subForm, phone: e.target.value })} />
            <OsInput label="Email" value={subForm.email} onChange={(e) => setSubForm({ ...subForm, email: e.target.value })} />
            <OsInput label="License number" value={subForm.license_number} onChange={(e) => setSubForm({ ...subForm, license_number: e.target.value })} />
            <OsInput label="Insurance expires" type="date" value={subForm.insurance_expires_at} onChange={(e) => setSubForm({ ...subForm, insurance_expires_at: e.target.value })} />
            <OsTextarea label="Notes" value={subForm.notes} onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!subForm.name || createSub.isPending} onClick={() => createSub.mutate()}>Save</OsButton>
          </div>
          {createSub.error ? <p className="mt-3 text-sm text-destructive">{(createSub.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}
    </>
  );
}
