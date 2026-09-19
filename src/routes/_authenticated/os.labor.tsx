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

const TRADES = ["POOL", "ELECTRICAL", "PLUMBING", "MASONRY", "EXCAVATION", "CONCRETE", "LANDSCAPE", "FENCING", "HVAC", "OTHER"];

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
  const [dialog, setDialog] = useState<null | "labor" | "sub" | "rate">(null);

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["estimating-catalog"] });
    client.invalidateQueries({ queryKey: ["labor-rates"] });
  };

  const [laborForm, setLaborForm] = useState({ name: "", cost_method: "DAILY", default_rate: "0", default_unit_code: "DAY", default_burden_factor: "30", description: "" });
  const [subForm, setSubForm] = useState({ name: "", trade: "", contact_name: "", phone: "", email: "", license_number: "", insurance_expires: "", notes: "" });
  const [rateForm, setRateForm] = useState({ labor_class_id: "", rate: "0", unit_code: "DAY", cost_method: "DAILY", burden_factor: "30", notes: "" });

  const createLabor = useMutation({
    mutationFn: async () => {
      const { data: inserted, error } = await supabase
        .from("labor_classes")
        .insert({
          name: laborForm.name,
          cost_method: laborForm.cost_method,
          default_rate: Number(laborForm.default_rate) || 0,
          default_unit_code: laborForm.default_unit_code,
          default_burden_factor: (Number(laborForm.default_burden_factor) || 0) / 100,
          description: laborForm.description || null,
        })
        .select("id")
        .single();
      if (error) throw error;
      const { error: rateError } = await supabase.from("labor_rates").insert({
        labor_class_id: inserted.id,
        rate: Number(laborForm.default_rate) || 0,
        unit_code: laborForm.default_unit_code,
        cost_method: laborForm.cost_method,
        burden_factor: (Number(laborForm.default_burden_factor) || 0) / 100,
        is_current: true,
      });
      if (rateError) throw rateError;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const createRate = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("labor_rates").insert({
        labor_class_id: rateForm.labor_class_id,
        rate: Number(rateForm.rate) || 0,
        unit_code: rateForm.unit_code,
        cost_method: rateForm.cost_method,
        burden_factor: (Number(rateForm.burden_factor) || 0) / 100,
        notes: rateForm.notes || null,
        is_current: true,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const createSub = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("subcontractors").insert({
        name: subForm.name,
        trades: subForm.trade ? [subForm.trade] : [],
        contact_name: subForm.contact_name || null,
        phone: subForm.phone || null,
        email: subForm.email || null,
        license_number: subForm.license_number || null,
        insurance_expires: subForm.insurance_expires || null,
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
        actions={
          <div className="flex gap-2">
            {tab === "labor" ? <OsButton variant="ghost" onClick={() => setDialog("rate")}>New rate</OsButton> : null}
            <OsButton onClick={() => setDialog(tab === "labor" ? "labor" : "sub")}>
              {tab === "labor" ? "Add labor class" : "Add subcontractor"}
            </OsButton>
          </div>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <OsMetric label="Labor classes" value={String(catalog?.laborClasses.length ?? 0)} />
        <OsMetric label="Subcontractors" value={String(catalog?.subcontractors.length ?? 0)} />
        <OsMetric label="Current labor rates" value={String(rates?.laborRates.length ?? 0)} accent />
        <OsMetric
          label="Insurance expiring"
          value={String((catalog?.subcontractors ?? []).filter((s) => s.insurance_expires && s.insurance_expires <= today).length)}
        />
      </div>

      <OsTabs
        tabs={[{ id: "labor", label: "Labor classes" }, { id: "subs", label: "Subcontractors" }]}
        active={tab}
        onChange={(id) => setTab(id as "labor" | "subs")}
      />

      {tab === "labor" ? (
        <OsCard>
          {(catalog?.laborClasses ?? []).length === 0 ? (
            <OsEmpty message="No labor classes yet." />
          ) : (
            <OsTable head={["Labor class", "Method", "Current rate", "Unit", "Burden", "Loaded rate"]}>
              {(catalog?.laborClasses ?? []).map((lc) => {
                const rate = laborRateFor(lc.id);
                const value = Number(rate?.rate ?? lc.default_rate);
                const burden = Number(rate?.burden_factor ?? lc.default_burden_factor);
                return (
                  <tr key={lc.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5 text-foreground">{lc.name}</td>
                    <td className="px-2 py-2.5"><OsPill label={rate?.cost_method ?? lc.cost_method} /></td>
                    <td className="px-2 py-2.5">{money(value)}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{rate?.unit_code ?? lc.default_unit_code}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{(burden * 100).toFixed(0)}%</td>
                    <td className="px-2 py-2.5 text-accent">{money(value * (1 + burden))}</td>
                  </tr>
                );
              })}
            </OsTable>
          )}
        </OsCard>
      ) : (
        <OsCard>
          {(catalog?.subcontractors ?? []).length === 0 ? (
            <OsEmpty message="No subcontractors yet." />
          ) : (
            <OsTable head={["Subcontractor", "Trades", "Contact", "Phone", "License", "Insurance"]}>
              {(catalog?.subcontractors ?? []).map((s) => {
                const expired = s.insurance_expires && s.insurance_expires <= today;
                return (
                  <tr key={s.id} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="px-2 py-2.5 text-foreground">{s.name}</td>
                    <td className="px-2 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {(s.trades ?? []).length ? s.trades.map((t: string) => <OsPill key={t} label={t} />) : "—"}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.contact_name ?? "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.phone ?? "—"}</td>
                    <td className="px-2 py-2.5 text-muted-foreground">{s.license_number ?? "—"}</td>
                    <td className={`px-2 py-2.5 ${expired ? "text-destructive" : "text-muted-foreground"}`}>{s.insurance_expires ?? "—"}</td>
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
            <OsSelect label="Cost method" value={laborForm.cost_method} onChange={(e) => setLaborForm({ ...laborForm, cost_method: e.target.value, default_unit_code: e.target.value === "HOURLY" ? "HR" : "DAY" })}>
              <option value="DAILY">Daily</option>
              <option value="HOURLY">Hourly</option>
            </OsSelect>
            <OsInput label="Rate" type="number" step="0.01" value={laborForm.default_rate} onChange={(e) => setLaborForm({ ...laborForm, default_rate: e.target.value })} />
            <OsInput label="Burden %" type="number" step="1" value={laborForm.default_burden_factor} onChange={(e) => setLaborForm({ ...laborForm, default_burden_factor: e.target.value })} />
            <OsTextarea label="Description" value={laborForm.description} onChange={(e) => setLaborForm({ ...laborForm, description: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!laborForm.name || createLabor.isPending} onClick={() => createLabor.mutate()}>Save</OsButton>
          </div>
          {createLabor.error ? <p className="mt-3 text-sm text-destructive">{(createLabor.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog === "rate" ? (
        <OsDialog title="New labor rate" onClose={() => setDialog(null)}>
          <p className="mb-3 text-sm text-muted-foreground">Saving a new rate expires the previous one. Estimates already built keep the rate they were priced with.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect label="Labor class" value={rateForm.labor_class_id} onChange={(e) => setRateForm({ ...rateForm, labor_class_id: e.target.value })}>
              <option value="">Select class</option>
              {(catalog?.laborClasses ?? []).map((lc) => <option key={lc.id} value={lc.id}>{lc.name}</option>)}
            </OsSelect>
            <OsSelect label="Cost method" value={rateForm.cost_method} onChange={(e) => setRateForm({ ...rateForm, cost_method: e.target.value, unit_code: e.target.value === "HOURLY" ? "HR" : "DAY" })}>
              <option value="DAILY">Daily</option>
              <option value="HOURLY">Hourly</option>
            </OsSelect>
            <OsInput label="Rate" type="number" step="0.01" value={rateForm.rate} onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })} />
            <OsInput label="Burden %" type="number" step="1" value={rateForm.burden_factor} onChange={(e) => setRateForm({ ...rateForm, burden_factor: e.target.value })} />
            <OsTextarea label="Notes" value={rateForm.notes} onChange={(e) => setRateForm({ ...rateForm, notes: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!rateForm.labor_class_id || createRate.isPending} onClick={() => createRate.mutate()}>Save rate</OsButton>
          </div>
          {createRate.error ? <p className="mt-3 text-sm text-destructive">{(createRate.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog === "sub" ? (
        <OsDialog title="Add subcontractor" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Name" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} />
            <OsSelect label="Primary trade" value={subForm.trade} onChange={(e) => setSubForm({ ...subForm, trade: e.target.value })}>
              <option value="">Select trade</option>
              {TRADES.map((t) => <option key={t} value={t}>{t}</option>)}
            </OsSelect>
            <OsInput label="Contact name" value={subForm.contact_name} onChange={(e) => setSubForm({ ...subForm, contact_name: e.target.value })} />
            <OsInput label="Phone" value={subForm.phone} onChange={(e) => setSubForm({ ...subForm, phone: e.target.value })} />
            <OsInput label="Email" value={subForm.email} onChange={(e) => setSubForm({ ...subForm, email: e.target.value })} />
            <OsInput label="License number" value={subForm.license_number} onChange={(e) => setSubForm({ ...subForm, license_number: e.target.value })} />
            <OsInput label="Insurance expires" type="date" value={subForm.insurance_expires} onChange={(e) => setSubForm({ ...subForm, insurance_expires: e.target.value })} />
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
