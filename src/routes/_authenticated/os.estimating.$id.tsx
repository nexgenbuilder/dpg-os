import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import { useOsSession } from "@/lib/os-session";
import { buildEstimateInput, useEstimate, useEstimatingCatalog, useVersionDetail } from "@/lib/estimating/data";
import { calcEstimate, calcLine, calcScope, compareTargets, priceFromMargin, priceFromMarkup } from "@/lib/estimating/calc";
import {
  COMMERCIAL_CLASS_LABELS,
  COMMERCIAL_CLASSES,
  EXECUTION_METHOD_LABELS,
  EXECUTION_METHODS,
  isVersionLocked,
  LINE_TYPE_LABELS,
  LINE_TYPES,
  RESPONSIBILITIES,
  VERSION_STATUS_LABELS,
  type CommercialClass,
  type LineType,
} from "@/lib/estimating/types";
import { OsCard, OsEmpty, OsPageHeader, OsPill } from "@/components/os/os-ui";
import { OsButton, OsDialog, OsInput, OsSelect, OsTextarea } from "@/components/os/os-form";

export const Route = createFileRoute("/_authenticated/os/estimating/$id")({
  head: () => ({ meta: [{ title: "Bid development — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: BidWorkspace,
});

function money2(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value);
}

function BidWorkspace() {
  const { id } = Route.useParams();
  const client = useQueryClient();
  const { data: session } = useOsSession();
  const { data: catalog } = useEstimatingCatalog();
  const { data: estimateData, isLoading } = useEstimate(id);

  const versions = estimateData?.versions ?? [];
  const [versionId, setVersionId] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!versionId && versions.length) setVersionId(versions[0]!.id);
  }, [versions, versionId]);

  const version = versions.find((v) => v.id === versionId) ?? versions[0];
  const locked = version ? isVersionLocked(version.status) : false;
  const { data: detail } = useVersionDetail(version?.id);

  const [includedOptional, setIncludedOptional] = useState<string[]>([]);
  const [priceInput, setPriceInput] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [dialog, setDialog] = useState<null | { kind: "scope" } | { kind: "line"; scopeId: string } | { kind: "factor"; scopeId?: string; lineId?: string } | { kind: "revision" }>(null);
  const [showMath, setShowMath] = useState(false);

  useEffect(() => {
    if (version) setPriceInput(String(Number(version.selling_price) || ""));
  }, [version?.id, version?.selling_price]);

  const input = useMemo(
    () =>
      buildEstimateInput(
        detail?.scopes ?? [],
        detail?.lines ?? [],
        (detail?.factorApps ?? []) as never,
        Number(priceInput) || 0,
        includedOptional,
      ),
    [detail, priceInput, includedOptional],
  );

  const result = useMemo(() => calcEstimate(input), [input]);
  const targets = compareTargets(result, catalog?.targets ?? { materials: 33.33, labor: 33.33, profit: 33.33 });

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["estimate-version", version?.id] });
    client.invalidateQueries({ queryKey: ["estimate", id] });
  };

  const savePricing = useMutation({
    mutationFn: async () => {
      if (!version) return;
      const { error } = await supabase
        .from("estimate_versions")
        .update({
          selling_price: Number(priceInput) || 0,
          projected_cost: result.projectedCost,
          projected_profit: result.projectedProfit,
          projected_margin: result.marginPercent,
          projected_markup: result.markupPercent,
        })
        .eq("id", version.id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const setStatus = useMutation({
    mutationFn: async (status: string) => {
      if (!version) return;
      const patch: Record<string, unknown> = { status };
      if (status === "APPROVED") { patch["approved_at"] = new Date().toISOString(); patch["approved_by"] = session?.userId ?? null; patch["locked_at"] = new Date().toISOString(); }
      if (status === "SENT") patch["sent_at"] = new Date().toISOString();
      if (status === "ACCEPTED") patch["accepted_at"] = new Date().toISOString();
      const { error } = await supabase.from("estimate_versions").update(patch as never).eq("id", version.id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const [revisionReason, setRevisionReason] = useState("");
  const createRevision = useMutation({
    mutationFn: async () => {
      if (!version || !detail) return null;
      const nextNumber = Math.max(...versions.map((v) => v.version_number)) + 1;
      const { data: newVersion, error } = await supabase
        .from("estimate_versions")
        .insert({
          estimate_id: id,
          version_number: nextNumber,
          status: "DRAFT",
          source_version_id: version.id,
          revision_reason: revisionReason || null,
          selling_price: version.selling_price,
          created_by: session?.userId ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;

      const scopeIdMap = new Map<string, string>();
      for (const scope of detail.scopes) {
        const { data: newScope, error: scopeError } = await supabase
          .from("estimate_scopes")
          .insert({
            version_id: newVersion.id,
            name: scope.name,
            description: scope.description,
            customer_description: scope.customer_description,
            internal_notes: scope.internal_notes,
            project_type: scope.project_type,
            quantity: scope.quantity,
            unit_code: scope.unit_code,
            execution_method: scope.execution_method,
            commercial_class: scope.commercial_class,
            sort_order: scope.sort_order,
          })
          .select("id")
          .single();
        if (scopeError) throw scopeError;
        scopeIdMap.set(scope.id, newScope.id);
      }

      const lineIdMap = new Map<string, string>();
      for (const line of detail.lines) {
        const { id: _omit, scope_id, created_at: _c, updated_at: _u, ...rest } = line as never as Record<string, unknown> & { id: string; scope_id: string };
        const { data: newLine, error: lineError } = await supabase
          .from("estimate_cost_lines")
          .insert({ ...(rest as object), scope_id: scopeIdMap.get(scope_id)! } as never)
          .select("id")
          .single();
        if (lineError) throw lineError;
        lineIdMap.set(line.id, newLine.id);
      }

      for (const app of detail.factorApps) {
        const { error: factorError } = await supabase.from("estimate_factor_applications").insert({
          version_id: newVersion.id,
          scope_id: app.scope_id ? scopeIdMap.get(app.scope_id) ?? null : null,
          cost_line_id: app.cost_line_id ? lineIdMap.get(app.cost_line_id) ?? null : null,
          factor_id: app.factor_id,
          name: app.name,
          factor_type: app.factor_type,
          value: app.value,
          calculation_mode: app.calculation_mode,
          applies_to: app.applies_to,
          sort_order: app.sort_order,
        });
        if (factorError) throw factorError;
      }

      if (version.status === "SENT" || version.status === "APPROVED") {
        await supabase.from("estimate_versions").update({ status: "SUPERSEDED" }).eq("id", version.id);
      }
      return newVersion.id;
    },
    onSuccess: (newId) => {
      setDialog(null);
      setRevisionReason("");
      client.invalidateQueries({ queryKey: ["estimate", id] });
      if (newId) setVersionId(newId);
    },
  });

  // ---- scope / line / factor creation ----
  const [scopeForm, setScopeForm] = useState({ name: "", quantity: "0", unit_code: "SQFT", execution_method: "SELF_PERFORM", commercial_class: "BASE", customer_description: "" });
  const addScope = useMutation({
    mutationFn: async () => {
      if (!version) return;
      const { error } = await supabase.from("estimate_scopes").insert({
        version_id: version.id,
        name: scopeForm.name,
        quantity: Number(scopeForm.quantity) || 0,
        unit_code: scopeForm.unit_code,
        execution_method: scopeForm.execution_method,
        commercial_class: scopeForm.commercial_class,
        customer_description: scopeForm.customer_description || null,
        sort_order: (detail?.scopes.length ?? 0) + 1,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const emptyLine = {
    line_type: "MATERIAL" as LineType,
    responsibility: "DPG",
    description: "",
    material_id: "",
    vendor_id: "",
    labor_class_id: "",
    subcontractor_id: "",
    quantity: "0",
    unit_code: "SQFT",
    unit_cost: "0",
    waste_factor: "0",
    crew_size: "1",
    duration: "1",
    burden_factor: "0",
    allowance_amount: "0",
    notes: "",
  };
  const [lineForm, setLineForm] = useState(emptyLine);

  const addLine = useMutation({
    mutationFn: async (scopeId: string) => {
      const material = (catalog?.materials ?? []).find((m) => m.id === lineForm.material_id);
      const laborClass = (catalog?.laborClasses ?? []).find((l) => l.id === lineForm.labor_class_id);
      const snapshot: Record<string, unknown> = { captured_at: new Date().toISOString() };
      if (material) snapshot["material"] = { name: material.name, unit_cost: material.default_unit_cost, unit_code: material.default_unit_code };
      if (laborClass) snapshot["labor_class"] = { name: laborClass.name, rate: laborClass.default_rate, unit_code: laborClass.default_unit_code };

      const { error } = await supabase.from("estimate_cost_lines").insert({
        scope_id: scopeId,
        line_type: lineForm.line_type,
        responsibility: lineForm.responsibility,
        description: lineForm.description || material?.name || laborClass?.name || "Line item",
        material_id: lineForm.material_id || null,
        vendor_id: lineForm.vendor_id || null,
        labor_class_id: lineForm.labor_class_id || null,
        subcontractor_id: lineForm.subcontractor_id || null,
        quantity: Number(lineForm.quantity) || 0,
        unit_code: lineForm.unit_code,
        unit_cost: Number(lineForm.unit_cost) || 0,
        waste_factor: (Number(lineForm.waste_factor) || 0) / 100,
        crew_size: Number(lineForm.crew_size) || 1,
        duration: Number(lineForm.duration) || 1,
        burden_factor: (Number(lineForm.burden_factor) || 0) / 100,
        allowance_amount: Number(lineForm.allowance_amount) || 0,
        rate_snapshot: snapshot as never,
        notes: lineForm.notes || null,
        sort_order: (detail?.lines.filter((l) => l.scope_id === scopeId).length ?? 0) + 1,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); setLineForm(emptyLine); refresh(); },
  });

  const deleteLine = useMutation({
    mutationFn: async (lineId: string) => {
      const { error } = await supabase.from("estimate_cost_lines").delete().eq("id", lineId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const deleteScope = useMutation({
    mutationFn: async (scopeId: string) => {
      await supabase.from("estimate_cost_lines").delete().eq("scope_id", scopeId);
      await supabase.from("estimate_factor_applications").delete().eq("scope_id", scopeId);
      const { error } = await supabase.from("estimate_scopes").delete().eq("id", scopeId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const updateScope = useMutation({
    mutationFn: async ({ scopeId, patch }: { scopeId: string; patch: Record<string, unknown> }) => {
      const { error } = await supabase.from("estimate_scopes").update(patch as never).eq("id", scopeId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const [factorForm, setFactorForm] = useState({ factor_id: "", name: "", factor_type: "PERCENTAGE", value: "0", calculation_mode: "ADDITIVE", applies_to: "PROJECT" });
  const addFactor = useMutation({
    mutationFn: async (target: { scopeId?: string | undefined; lineId?: string | undefined }) => {
      if (!version) return;
      const preset = (catalog?.factors ?? []).find((f) => f.id === factorForm.factor_id);
      const { error } = await supabase.from("estimate_factor_applications").insert({
        version_id: version.id,
        scope_id: target.scopeId ?? null,
        cost_line_id: target.lineId ?? null,
        factor_id: preset?.id ?? null,
        name: preset?.name ?? factorForm.name,
        factor_type: preset?.factor_type ?? factorForm.factor_type,
        value: Number(factorForm.value) || Number(preset?.default_value) || 0,
        calculation_mode: preset?.calculation_mode ?? factorForm.calculation_mode,
        applies_to: target.lineId ? "LINE" : target.scopeId ? "SCOPE" : "PROJECT",
        sort_order: (detail?.factorApps.length ?? 0) + 1,
      });
      if (error) throw error;
    },
    onSuccess: () => { setDialog(null); refresh(); },
  });

  const deleteFactor = useMutation({
    mutationFn: async (factorAppId: string) => {
      const { error } = await supabase.from("estimate_factor_applications").delete().eq("id", factorAppId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  if (isLoading) return <OsCard><OsEmpty message="Loading estimate…" /></OsCard>;
  const estimate = estimateData?.estimate;
  if (!estimate) return <OsCard><OsEmpty message="Estimate not found." /></OsCard>;

  const contact = estimate.contact as { first_name: string; last_name: string } | null;
  const company = estimate.company as { name: string } | null;
  const property = estimate.property as { address: string; city: string | null } | null;
  const opportunity = estimate.opportunity as { id: string; name: string; opportunity_code: string } | null;

  const scopeResults = new Map(input.scopes.map((s) => [s.id, calcScope(s)]));
  const projectFactorApps = (detail?.factorApps ?? []).filter((f) => !f.scope_id && !f.cost_line_id);

  return (
    <>
      <OsPageHeader
        eyebrow={`Bid development · ${estimate.estimate_code}`}
        title={estimate.name}
        subtitle={[
          contact ? `${contact.first_name} ${contact.last_name}` : company?.name,
          property ? [property.address, property.city].filter(Boolean).join(", ") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <OsButton variant="ghost" onClick={() => setShowMath((v) => !v)}>{showMath ? "Hide math" : "Show math"}</OsButton>
            <OsButton variant="ghost" onClick={() => setDialog({ kind: "revision" })}>New revision</OsButton>
            {!locked ? <OsButton onClick={() => setDialog({ kind: "scope" })}>Add scope</OsButton> : null}
          </div>
        }
      />

      {opportunity ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Linked opportunity:{" "}
          <Link to="/os/opportunities/$id" params={{ id: opportunity.id }} className="text-accent hover:underline">
            {opportunity.opportunity_code} — {opportunity.name}
          </Link>
        </p>
      ) : null}

      {/* Version bar */}
      <OsCard className="mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <OsSelect label="Version" value={version?.id ?? ""} onChange={(e) => setVersionId(e.target.value)} className="w-56">
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.version_number} — {VERSION_STATUS_LABELS[v.status as keyof typeof VERSION_STATUS_LABELS] ?? v.status}
              </option>
            ))}
          </OsSelect>
          <div className="pb-1">
            <OsPill
              label={locked ? "Locked" : "Editable"}
              tone={locked ? "warn" : "good"}
            />
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {version?.status === "DRAFT" ? <OsButton variant="ghost" onClick={() => setStatus.mutate("IN_REVIEW")}>Send to internal review</OsButton> : null}
            {version?.status === "IN_REVIEW" ? <OsButton onClick={() => setStatus.mutate("APPROVED")}>Approve for proposal</OsButton> : null}
            {version?.status === "APPROVED" ? <OsButton onClick={() => setStatus.mutate("SENT")}>Mark as sent</OsButton> : null}
            {version?.status === "SENT" ? (
              <>
                <OsButton onClick={() => setStatus.mutate("ACCEPTED")}>Mark accepted</OsButton>
                <OsButton variant="danger" onClick={() => setStatus.mutate("REJECTED")}>Mark rejected</OsButton>
              </>
            ) : null}
          </div>
        </div>
        {version?.revision_reason ? (
          <p className="mt-3 text-sm text-muted-foreground">Revision reason: {version.revision_reason}</p>
        ) : null}
        {locked ? (
          <p className="mt-3 text-sm text-muted-foreground">
            This version is locked. Financial values cannot change. Create a revision to continue pricing — the original version stays intact.
          </p>
        ) : null}
      </OsCard>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        {/* Scopes */}
        <div className="space-y-4">
          {(detail?.scopes ?? []).length === 0 ? (
            <OsCard><OsEmpty message="No scopes yet. Add the first scope of work." /></OsCard>
          ) : null}

          {(detail?.scopes ?? []).map((scope) => {
            const res = scopeResults.get(scope.id);
            const lines = (detail?.lines ?? []).filter((l) => l.scope_id === scope.id);
            const scopeFactorApps = (detail?.factorApps ?? []).filter((f) => f.scope_id === scope.id && !f.cost_line_id);
            const isOpen = expanded.includes(scope.id);
            const priced = scope.commercial_class === "BASE" || includedOptional.includes(scope.id);
            return (
              <OsCard key={scope.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <button
                      onClick={() => setExpanded((prev) => (isOpen ? prev.filter((x) => x !== scope.id) : [...prev, scope.id]))}
                      className="display text-left text-xl hover:text-accent"
                    >
                      {isOpen ? "−" : "+"} {scope.name}
                    </button>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <OsPill label={COMMERCIAL_CLASS_LABELS[scope.commercial_class as CommercialClass] ?? scope.commercial_class} tone={scope.commercial_class === "BASE" ? "accent" : "muted"} />
                      <OsPill label={EXECUTION_METHOD_LABELS[scope.execution_method as keyof typeof EXECUTION_METHOD_LABELS] ?? scope.execution_method} />
                      <span className="text-xs text-muted-foreground">{Number(scope.quantity).toLocaleString()} {scope.unit_code}</span>
                      {scope.commercial_class === "OPTIONAL" || scope.commercial_class === "ALTERNATE" ? (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={includedOptional.includes(scope.id)}
                            onChange={(e) =>
                              setIncludedOptional((prev) => (e.target.checked ? [...prev, scope.id] : prev.filter((x) => x !== scope.id)))
                            }
                          />
                          Include in price
                        </label>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">DPG cost</p>
                    <p className={`display text-2xl ${priced ? "text-accent" : "text-muted-foreground"}`}>{money2(res?.dpgCost ?? 0)}</p>
                    {res && res.nonDpgCost > 0 ? (
                      <p className="text-xs text-muted-foreground">{money2(res.nonDpgCost)} carried by others</p>
                    ) : null}
                  </div>
                </div>

                {isOpen ? (
                  <div className="mt-4 space-y-4 border-t border-[var(--os-border)] pt-4">
                    {!locked ? (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <OsSelect
                          label="Execution method"
                          value={scope.execution_method}
                          onChange={(e) => updateScope.mutate({ scopeId: scope.id, patch: { execution_method: e.target.value } })}
                        >
                          {EXECUTION_METHODS.map((m) => <option key={m} value={m}>{EXECUTION_METHOD_LABELS[m]}</option>)}
                        </OsSelect>
                        <OsSelect
                          label="Commercial class"
                          value={scope.commercial_class}
                          onChange={(e) => updateScope.mutate({ scopeId: scope.id, patch: { commercial_class: e.target.value } })}
                        >
                          {COMMERCIAL_CLASSES.map((c) => <option key={c} value={c}>{COMMERCIAL_CLASS_LABELS[c]}</option>)}
                        </OsSelect>
                        <OsInput
                          label="Quantity"
                          type="number"
                          defaultValue={String(scope.quantity)}
                          onBlur={(e) => updateScope.mutate({ scopeId: scope.id, patch: { quantity: Number(e.target.value) || 0 } })}
                        />
                      </div>
                    ) : null}

                    {/* Cost lines */}
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-[var(--os-border)]">
                            {["Line", "Type", "Responsibility", "Qty", "Rate", "Total", "DPG cost", ""].map((h) => (
                              <th key={h} className="px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {lines.length === 0 ? (
                            <tr><td colSpan={8} className="px-2 py-4 text-sm text-muted-foreground">No cost lines yet.</td></tr>
                          ) : null}
                          {lines.map((line) => {
                            const lineInput = input.scopes.find((s) => s.id === scope.id)?.lines.find((l) => l.id === line.id);
                            const lineResult = lineInput ? calcLine(lineInput) : null;
                            const lineFactors = (detail?.factorApps ?? []).filter((f) => f.cost_line_id === line.id);
                            return (
                              <tr key={line.id} className="border-b border-[var(--os-border)]/50 align-top last:border-0">
                                <td className="px-2 py-2.5">
                                  <span className="text-foreground">{line.description}</span>
                                  {lineFactors.length ? (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {lineFactors.map((f) => (
                                        <button key={f.id} onClick={() => !locked && deleteFactor.mutate(f.id)} className="text-[10px] uppercase tracking-[0.12em] text-accent">
                                          {f.name} {f.factor_type === "PERCENTAGE" ? `${f.value}%` : money2(Number(f.value))} ×
                                        </button>
                                      ))}
                                    </div>
                                  ) : null}
                                  {showMath && lineResult ? (
                                    <p className="mt-1 text-[11px] text-muted-foreground">{lineResult.formula}</p>
                                  ) : null}
                                </td>
                                <td className="px-2 py-2.5"><OsPill label={LINE_TYPE_LABELS[line.line_type as LineType] ?? line.line_type} /></td>
                                <td className="px-2 py-2.5 text-muted-foreground">{line.responsibility}</td>
                                <td className="px-2 py-2.5 text-muted-foreground">
                                  {line.line_type === "LABOR"
                                    ? `${line.crew_size} × ${line.duration}`
                                    : line.line_type === "ALLOWANCE"
                                      ? "—"
                                      : `${Number(lineResult?.adjustedQuantity ?? line.quantity).toLocaleString()} ${line.unit_code}`}
                                </td>
                                <td className="px-2 py-2.5 text-muted-foreground">
                                  {line.line_type === "ALLOWANCE" ? "allowance" : money2(Number(line.unit_cost))}
                                </td>
                                <td className="px-2 py-2.5">{money2(lineResult?.totalAmount ?? 0)}</td>
                                <td className={`px-2 py-2.5 ${lineResult?.dpgCost ? "text-accent" : "text-muted-foreground"}`}>{money2(lineResult?.dpgCost ?? 0)}</td>
                                <td className="px-2 py-2.5 text-right">
                                  {!locked ? (
                                    <div className="flex justify-end gap-2">
                                      <button onClick={() => { setFactorForm({ ...factorForm, applies_to: "LINE" }); setDialog({ kind: "factor", lineId: line.id }); }} className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-accent">Factor</button>
                                      <button onClick={() => deleteLine.mutate(line.id)} className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-destructive">Delete</button>
                                    </div>
                                  ) : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {scopeFactorApps.length ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Scope factors</span>
                        {scopeFactorApps.map((f) => (
                          <button key={f.id} onClick={() => !locked && deleteFactor.mutate(f.id)} className="border border-accent/50 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-accent">
                            {f.name} {f.factor_type === "PERCENTAGE" ? `${f.value}%` : money2(Number(f.value))} ×
                          </button>
                        ))}
                        <span className="text-xs text-muted-foreground">+{money2(res?.scopeFactorAmount ?? 0)}</span>
                      </div>
                    ) : null}

                    {!locked ? (
                      <div className="flex flex-wrap gap-2">
                        <OsButton onClick={() => { setLineForm({ ...emptyLine, unit_code: scope.unit_code }); setDialog({ kind: "line", scopeId: scope.id }); }}>Add cost line</OsButton>
                        <OsButton variant="ghost" onClick={() => setDialog({ kind: "factor", scopeId: scope.id })}>Add scope factor</OsButton>
                        <OsButton variant="danger" onClick={() => deleteScope.mutate(scope.id)}>Delete scope</OsButton>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </OsCard>
            );
          })}
        </div>

        {/* Financial panel */}
        <div className="space-y-4">
          <OsCard>
            <h2 className="display mb-4 text-xl">Financial summary</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Base scopes" value={money2(result.baseScopeCost)} />
              <Row label="Selected options" value={money2(result.directCost - result.baseScopeCost)} />
              <Row label="Direct cost" value={money2(result.directCost)} strong />
              <Row label="Project factors" value={money2(result.projectFactorAmount)} />
              <Row label="Projected cost" value={money2(result.projectedCost)} strong />
            </dl>

            <div className="mt-4 border-t border-[var(--os-border)] pt-4">
              <OsInput
                label="Selling price"
                type="number"
                step="0.01"
                value={priceInput}
                disabled={locked}
                onChange={(e) => setPriceInput(e.target.value)}
              />
              {!locked ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <OsButton variant="ghost" onClick={() => setPriceInput(String(priceFromMarkup(result.projectedCost, catalog?.defaultMarkup ?? 40)))}>
                    Price at {catalog?.defaultMarkup ?? 40}% markup
                  </OsButton>
                  <OsButton variant="ghost" onClick={() => setPriceInput(String(priceFromMargin(result.projectedCost, catalog?.targets.profit ?? 33.33)))}>
                    Price at target margin
                  </OsButton>
                </div>
              ) : null}
            </div>

            <dl className="mt-4 space-y-2 border-t border-[var(--os-border)] pt-4 text-sm">
              <Row label="Projected profit" value={money2(result.projectedProfit)} strong />
              <Row label="Margin" value={`${result.marginPercent.toFixed(2)}%`} />
              <Row label="Markup" value={`${result.markupPercent.toFixed(2)}%`} />
            </dl>

            {!locked ? (
              <OsButton className="mt-4 w-full" disabled={savePricing.isPending} onClick={() => savePricing.mutate()}>
                {savePricing.isPending ? "Saving…" : "Save pricing to version"}
              </OsButton>
            ) : null}
            {savePricing.error ? <p className="mt-3 text-sm text-destructive">{(savePricing.error as Error).message}</p> : null}
          </OsCard>

          <OsCard>
            <h2 className="display mb-4 text-xl">Target economics</h2>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--os-border)]">
                  {["", "Target", "Current", "Variance"].map((h) => (
                    <th key={h} className="py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {targets.rows.map((row) => (
                  <tr key={row.label} className="border-b border-[var(--os-border)]/50 last:border-0">
                    <td className="py-2 text-foreground">{row.label}</td>
                    <td className="py-2 text-muted-foreground">{row.target.toFixed(2)}%</td>
                    <td className="py-2">{row.current.toFixed(2)}%</td>
                    <td className={`py-2 ${row.variance >= 0 ? "text-emerald-400" : "text-destructive"}`}>
                      {row.variance >= 0 ? "+" : ""}{row.variance.toFixed(2)} pp
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              Other costs (equipment, subcontract, allowances and other): {money2(targets.otherAmount)} · {targets.otherPercent.toFixed(2)}% of price.
              These are tracked separately and never folded into the materials/labor/profit targets.
            </p>
          </OsCard>

          <OsCard>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="display text-xl">Project factors</h2>
              {!locked ? <OsButton variant="ghost" onClick={() => setDialog({ kind: "factor" })}>Add</OsButton> : null}
            </div>
            {projectFactorApps.length === 0 ? (
              <p className="text-sm text-muted-foreground">No project-level factors applied.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {projectFactorApps.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-2">
                    <span>{f.name} — {f.factor_type === "PERCENTAGE" ? `${f.value}%` : money2(Number(f.value))} ({f.calculation_mode.toLowerCase()})</span>
                    {!locked ? (
                      <button onClick={() => deleteFactor.mutate(f.id)} className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-destructive">Remove</button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {showMath && result.projectSteps.length ? (
              <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                {result.projectSteps.map((s, i) => (
                  <li key={i}>{s.name}: {money2(s.amount)} → {money2(s.runningTotal)}</li>
                ))}
              </ul>
            ) : null}
          </OsCard>

          <OsCard>
            <h2 className="display mb-3 text-xl">Not in this price</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Options not selected" value={money2(result.optionalScopeCost - (result.directCost - result.baseScopeCost))} />
              <Row label="Alternates" value={money2(result.alternateScopeCost)} />
              <Row label="Excluded scopes" value={money2(result.excludedScopeCost)} />
            </dl>
          </OsCard>
        </div>
      </div>

      {/* Dialogs */}
      {dialog?.kind === "scope" ? (
        <OsDialog title="Add scope" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsInput label="Scope name" value={scopeForm.name} onChange={(e) => setScopeForm({ ...scopeForm, name: e.target.value })} className="sm:col-span-2" />
            <OsInput label="Quantity" type="number" value={scopeForm.quantity} onChange={(e) => setScopeForm({ ...scopeForm, quantity: e.target.value })} />
            <OsSelect label="Unit" value={scopeForm.unit_code} onChange={(e) => setScopeForm({ ...scopeForm, unit_code: e.target.value })}>
              {(catalog?.units ?? []).map((u) => <option key={u.code} value={u.code}>{u.code} — {u.name}</option>)}
            </OsSelect>
            <OsSelect label="Execution method" value={scopeForm.execution_method} onChange={(e) => setScopeForm({ ...scopeForm, execution_method: e.target.value })}>
              {EXECUTION_METHODS.map((m) => <option key={m} value={m}>{EXECUTION_METHOD_LABELS[m]}</option>)}
            </OsSelect>
            <OsSelect label="Commercial class" value={scopeForm.commercial_class} onChange={(e) => setScopeForm({ ...scopeForm, commercial_class: e.target.value })}>
              {COMMERCIAL_CLASSES.map((c) => <option key={c} value={c}>{COMMERCIAL_CLASS_LABELS[c]}</option>)}
            </OsSelect>
            <OsTextarea label="Customer-facing description" value={scopeForm.customer_description} onChange={(e) => setScopeForm({ ...scopeForm, customer_description: e.target.value })} className="sm:col-span-2" />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={!scopeForm.name || addScope.isPending} onClick={() => addScope.mutate()}>Add scope</OsButton>
          </div>
          {addScope.error ? <p className="mt-3 text-sm text-destructive">{(addScope.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog?.kind === "line" ? (
        <OsDialog title="Add cost line" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect label="Line type" value={lineForm.line_type} onChange={(e) => setLineForm({ ...lineForm, line_type: e.target.value as LineType })}>
              {LINE_TYPES.map((t) => <option key={t} value={t}>{LINE_TYPE_LABELS[t]}</option>)}
            </OsSelect>
            <OsSelect label="Cost responsibility" value={lineForm.responsibility} onChange={(e) => setLineForm({ ...lineForm, responsibility: e.target.value })}>
              {RESPONSIBILITIES.map((r) => <option key={r} value={r}>{r}</option>)}
            </OsSelect>

            {lineForm.line_type === "MATERIAL" ? (
              <>
                <OsSelect
                  label="Material"
                  value={lineForm.material_id}
                  onChange={(e) => {
                    const m = (catalog?.materials ?? []).find((x) => x.id === e.target.value);
                    const rate = (catalog?.vendorRates ?? []).find((r) => r.material_id === e.target.value);
                    setLineForm({
                      ...lineForm,
                      material_id: e.target.value,
                      description: m?.name ?? lineForm.description,
                      unit_code: m?.default_unit_code ?? lineForm.unit_code,
                      unit_cost: String(rate?.cost_per_unit ?? m?.default_unit_cost ?? 0),
                      waste_factor: String(((m?.default_waste_factor ?? 0) as number) * 100),
                      vendor_id: rate?.vendor_id ?? m?.preferred_vendor_id ?? "",
                    });
                  }}
                >
                  <option value="">Custom material</option>
                  {(catalog?.materials ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </OsSelect>
                <OsSelect label="Vendor" value={lineForm.vendor_id} onChange={(e) => setLineForm({ ...lineForm, vendor_id: e.target.value })}>
                  <option value="">None</option>
                  {(catalog?.vendors ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </OsSelect>
              </>
            ) : null}

            {lineForm.line_type === "LABOR" ? (
              <OsSelect
                label="Labor class"
                value={lineForm.labor_class_id}
                onChange={(e) => {
                  const lc = (catalog?.laborClasses ?? []).find((x) => x.id === e.target.value);
                  setLineForm({
                    ...lineForm,
                    labor_class_id: e.target.value,
                    description: lc?.name ?? lineForm.description,
                    unit_cost: String(lc?.default_rate ?? 0),
                    unit_code: lc?.default_unit_code ?? "DAY",
                    burden_factor: String(((lc?.default_burden_factor ?? 0) as number) * 100),
                  });
                }}
              >
                <option value="">Custom labor</option>
                {(catalog?.laborClasses ?? []).map((lc) => <option key={lc.id} value={lc.id}>{lc.name}</option>)}
              </OsSelect>
            ) : null}

            {lineForm.line_type === "SUBCONTRACT" ? (
              <OsSelect label="Subcontractor" value={lineForm.subcontractor_id} onChange={(e) => setLineForm({ ...lineForm, subcontractor_id: e.target.value, description: (catalog?.subcontractors ?? []).find((s) => s.id === e.target.value)?.name ?? lineForm.description })}>
                <option value="">Select subcontractor</option>
                {(catalog?.subcontractors ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </OsSelect>
            ) : null}

            <OsInput label="Description" value={lineForm.description} onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })} className="sm:col-span-2" />

            {lineForm.line_type === "ALLOWANCE" ? (
              <OsInput label="Allowance amount" type="number" step="0.01" value={lineForm.allowance_amount} onChange={(e) => setLineForm({ ...lineForm, allowance_amount: e.target.value })} />
            ) : lineForm.line_type === "LABOR" ? (
              <>
                <OsInput label="Crew size" type="number" value={lineForm.crew_size} onChange={(e) => setLineForm({ ...lineForm, crew_size: e.target.value })} />
                <OsInput label="Duration (days)" type="number" step="0.5" value={lineForm.duration} onChange={(e) => setLineForm({ ...lineForm, duration: e.target.value })} />
                <OsInput label="Rate per unit" type="number" step="0.01" value={lineForm.unit_cost} onChange={(e) => setLineForm({ ...lineForm, unit_cost: e.target.value })} />
                <OsInput label="Burden %" type="number" step="1" value={lineForm.burden_factor} onChange={(e) => setLineForm({ ...lineForm, burden_factor: e.target.value })} />
              </>
            ) : (
              <>
                <OsInput label="Quantity" type="number" step="0.01" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} />
                <OsSelect label="Unit" value={lineForm.unit_code} onChange={(e) => setLineForm({ ...lineForm, unit_code: e.target.value })}>
                  {(catalog?.units ?? []).map((u) => <option key={u.code} value={u.code}>{u.code}</option>)}
                </OsSelect>
                <OsInput label="Unit cost" type="number" step="0.01" value={lineForm.unit_cost} onChange={(e) => setLineForm({ ...lineForm, unit_cost: e.target.value })} />
                <OsInput label="Waste %" type="number" step="0.1" value={lineForm.waste_factor} onChange={(e) => setLineForm({ ...lineForm, waste_factor: e.target.value })} />
              </>
            )}

            <OsTextarea label="Notes" value={lineForm.notes} onChange={(e) => setLineForm({ ...lineForm, notes: e.target.value })} className="sm:col-span-2" />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Quantity is always recorded for the field, even when the cost is carried by a subcontractor or the customer. Responsibility only controls whose money it is.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={addLine.isPending} onClick={() => addLine.mutate(dialog.scopeId)}>Add line</OsButton>
          </div>
          {addLine.error ? <p className="mt-3 text-sm text-destructive">{(addLine.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog?.kind === "factor" ? (
        <OsDialog title="Apply factor" onClose={() => setDialog(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OsSelect
              label="Factor"
              value={factorForm.factor_id}
              onChange={(e) => {
                const preset = (catalog?.factors ?? []).find((f) => f.id === e.target.value);
                setFactorForm({ ...factorForm, factor_id: e.target.value, value: String(preset?.default_value ?? factorForm.value) });
              }}
            >
              <option value="">Custom factor</option>
              {(catalog?.factors ?? []).map((f) => (
                <option key={f.id} value={f.id}>{f.name} ({f.factor_type === "PERCENTAGE" ? `${f.default_value}%` : f.default_value})</option>
              ))}
            </OsSelect>
            <OsInput label="Value" type="number" step="0.01" value={factorForm.value} onChange={(e) => setFactorForm({ ...factorForm, value: e.target.value })} />
            {!factorForm.factor_id ? (
              <>
                <OsInput label="Custom name" value={factorForm.name} onChange={(e) => setFactorForm({ ...factorForm, name: e.target.value })} />
                <OsSelect label="Type" value={factorForm.factor_type} onChange={(e) => setFactorForm({ ...factorForm, factor_type: e.target.value })}>
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FLAT">Flat amount</option>
                  <option value="UNIT_BASED">Per unit</option>
                </OsSelect>
                <OsSelect label="Calculation" value={factorForm.calculation_mode} onChange={(e) => setFactorForm({ ...factorForm, calculation_mode: e.target.value })}>
                  <option value="ADDITIVE">Additive</option>
                  <option value="COMPOUND">Compound</option>
                </OsSelect>
              </>
            ) : null}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton
              disabled={addFactor.isPending}
              onClick={() => addFactor.mutate({ scopeId: dialog.scopeId, lineId: dialog.lineId })}
            >
              Apply factor
            </OsButton>
          </div>
          {addFactor.error ? <p className="mt-3 text-sm text-destructive">{(addFactor.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}

      {dialog?.kind === "revision" ? (
        <OsDialog title="Create revision" onClose={() => setDialog(null)}>
          <p className="mb-3 text-sm text-muted-foreground">
            This clones v{version?.version_number} into a new editable draft. The source version is preserved exactly as it stands.
          </p>
          <OsTextarea label="Revision reason" value={revisionReason} onChange={(e) => setRevisionReason(e.target.value)} />
          <div className="mt-4 flex justify-end gap-2">
            <OsButton variant="ghost" onClick={() => setDialog(null)}>Cancel</OsButton>
            <OsButton disabled={createRevision.isPending} onClick={() => createRevision.mutate()}>
              {createRevision.isPending ? "Cloning…" : "Create revision"}
            </OsButton>
          </div>
          {createRevision.error ? <p className="mt-3 text-sm text-destructive">{(createRevision.error as Error).message}</p> : null}
        </OsDialog>
      ) : null}
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "display text-lg text-foreground" : "text-foreground"}>{value}</dd>
    </div>
  );
}
