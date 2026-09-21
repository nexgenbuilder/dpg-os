import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { calcProjectBudget } from "@/lib/estimating/calc";
import {
  canMatchMaterial,
  currentReconciliationMaterials,
  reconciliationPlan,
  type ReconciliationPreview,
} from "@/lib/project-reconciliation";
import { OsActions, OsActionButton } from "./os-actions";
import { OsButton, OsSelect, OsTable, OsTextarea } from "./os-form";
import { OsCard, OsField, labelize } from "./os-ui";

const dollars = (n: number | null) =>
  n === null
    ? "Not recorded"
    : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });
const quantity = (n: number) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });

export function ProjectReconciliation({
  versionId,
  projectId,
  onPendingChange,
  onConnected,
}: {
  versionId: string;
  projectId: string;
  onPendingChange: (pending: boolean) => void;
  onConnected: (id: string) => Promise<void>;
}) {
  const [generation, setGeneration] = useState(0);
  const preview = useQuery({
    queryKey: ["project-reconciliation", versionId, projectId, generation],
    queryFn: async () => {
      const result = await supabase.rpc("preview_project_reconciliation", {
        _version_id: versionId,
        _project_id: projectId,
      });
      if (result.error) throw result.error;
      return result.data as unknown as ReconciliationPreview;
    },
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  if (preview.isPending)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading the current project plan…
      </p>
    );
  if (preview.error)
    return (
      <div role="alert" className="space-y-3 text-sm text-destructive">
        <p>{preview.error.message}</p>
        <OsButton variant="ghost" onClick={() => void preview.refetch()}>
          Retry project review
        </OsButton>
      </div>
    );
  return (
    <ReconciliationReview
      key={`${projectId}-${generation}-${preview.data.review_token}`}
      preview={preview.data}
      onRefresh={() => setGeneration((n) => n + 1)}
      onPendingChange={onPendingChange}
      onConnected={onConnected}
    />
  );
}

function ReconciliationReview({
  preview,
  onRefresh,
  onPendingChange,
  onConnected,
}: {
  preview: ReconciliationPreview;
  onRefresh: () => void;
  onPendingChange: (pending: boolean) => void;
  onConnected: (id: string) => Promise<void>;
}) {
  const current = currentReconciliationMaterials(preview);
  const currentBudget = calcProjectBudget(preview.project, preview.approved_changes);
  const connectedBudget = calcProjectBudget(
    {
      ...preview.project,
      contract_value: preview.version.selling_price,
      estimated_cost: preview.version.projected_cost,
    },
    preview.approved_changes,
  );
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(current.length === 0);
  const [acknowledged, setAcknowledged] = useState(false);
  const [notes, setNotes] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const remaining = current.filter((m) => !choices[m.id]).length;
  const plan = remaining === 0 ? reconciliationPlan(preview, choices) : null;
  const connect = useMutation({
    mutationFn: async () => {
      if (!acknowledged || !plan)
        throw new Error("Review the quantities and values before confirming.");
      const result = await supabase.rpc("reconcile_estimate_project", {
        _version_id: preview.version.id,
        _project_id: preview.project.id,
        _review_token: preview.review_token,
        _decisions: plan.decisions,
        _notes: notes.trim(),
      });
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: onConnected,
    onSettled: () => onPendingChange(false),
  });
  const changeStep = (review: boolean) => {
    setReviewing(review);
    setAcknowledged(false);
    connect.reset();
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="space-y-5 border-t border-[var(--os-border)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">
          {reviewing ? "2. Review and connect" : "1. Match current materials"}
        </h3>
        <OsActionButton action="restore" disabled={connect.isPending} onClick={onRefresh}>
          Refresh review
        </OsActionButton>
      </div>
      <p className="text-sm text-muted-foreground">
        {reviewing
          ? "Confirm the plan below. The accepted contract and cost budget become permanently locked when connected."
          : "For each current material, choose an estimate item to receive its allocated and used quantities, or keep it as a separate requirement. Only compatible units and supplier responsibility can be matched."}
      </p>
      {!reviewing ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              {current.length - remaining} of {current.length} materials reviewed
            </p>
            <OsButton
              variant="ghost"
              onClick={() =>
                setChoices((previous) =>
                  Object.fromEntries(current.map((m) => [m.id, previous[m.id] || "KEEP"])),
                )
              }
            >
              Keep remaining as separate requirements
            </OsButton>
          </div>
          {current.map((material) => {
            const compatible = preview.lines.filter((line) => canMatchMaterial(material, line));
            return (
              <OsCard key={material.id} className="space-y-4">
                <div>
                  <h4 className="font-semibold">{material.name}</h4>
                  <p className="text-xs text-muted-foreground">
                    {material.scope_name ?? "Earlier plan"} · Supplied by{" "}
                    {labelize(material.responsibility)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <OsField
                    label="Planned"
                    value={`${quantity(material.quantity_required)} ${material.unit_code}`}
                  />
                  <OsField
                    label="Allocated"
                    value={`${quantity(material.quantity_allocated)} ${material.unit_code}`}
                  />
                  <OsField
                    label="Used"
                    value={`${quantity(material.quantity_consumed)} ${material.unit_code}`}
                  />
                  <OsField label="Earlier unit rate" value={dollars(material.unit_cost)} />
                </div>
                <OsSelect
                  label={`What should happen to ${material.name}?`}
                  value={choices[material.id] ?? ""}
                  onChange={(e) =>
                    setChoices((previous) => ({ ...previous, [material.id]: e.target.value }))
                  }
                >
                  <option value="">Choose an action</option>
                  <option value="KEEP">Keep as a separate requirement</option>
                  {compatible.map((line) => (
                    <option key={line.id} value={line.id}>
                      Match: {line.scope_name} · {line.description} ·{" "}
                      {quantity(line.quantity_required)} {line.unit_code} ·{" "}
                      {dollars(line.unit_cost)}/{line.unit_code}
                    </option>
                  ))}
                </OsSelect>
                {!compatible.length ? (
                  <p className="text-xs text-muted-foreground">
                    No compatible estimate item. Keep this requirement separately.
                  </p>
                ) : null}
              </OsCard>
            );
          })}
          <OsButton disabled={remaining > 0} onClick={() => changeStep(true)}>
            Review connection
          </OsButton>
        </>
      ) : plan ? (
        <>
          <OsCard className="overflow-hidden p-0">
            <OsTable head={["Project budget", "Before", "After connection"]}>
              <tr>
                <td>Original contract</td>
                <td>{dollars(preview.project.contract_value)}</td>
                <td>{dollars(preview.version.selling_price)}</td>
              </tr>
              <tr>
                <td>Original cost budget</td>
                <td>{dollars(preview.project.estimated_cost)}</td>
                <td>{dollars(preview.version.projected_cost)}</td>
              </tr>
              {preview.approved_changes.length ? (
                <>
                  <tr>
                    <td>Current contract, with approved changes</td>
                    <td>{dollars(currentBudget.currentContract)}</td>
                    <td>{dollars(connectedBudget.currentContract)}</td>
                  </tr>
                  <tr>
                    <td>
                      {currentBudget.missingCostCount
                        ? "Known cost budget, with approved changes"
                        : "Current cost budget, with approved changes"}
                    </td>
                    <td>{dollars(currentBudget.knownCostBudget)}</td>
                    <td>{dollars(connectedBudget.knownCostBudget)}</td>
                  </tr>
                </>
              ) : null}
            </OsTable>
          </OsCard>
          {preview.approved_changes.length ? (
            <p className="text-xs text-muted-foreground">
              Already approved change orders remain separate from the accepted budget and are
              included in current totals.{" "}
              {currentBudget.missingCostCount
                ? `${currentBudget.missingCostCount} earlier change costs are still unknown; cost totals include only recorded amounts.`
                : ""}
            </p>
          ) : null}
          <div className="space-y-2">
            <h4 className="font-semibold">Current material values</h4>
            <OsCard className="overflow-hidden p-0">
              <OsTable head={["DPG materials", "Before", "After connection"]}>
                <tr>
                  <td>Planned value</td>
                  <td>{dollars(plan.before.plannedValue)}</td>
                  <td>{dollars(plan.after.plannedValue)}</td>
                </tr>
                <tr>
                  <td>Allocated value</td>
                  <td>{dollars(plan.before.allocatedValue)}</td>
                  <td>{dollars(plan.after.allocatedValue)}</td>
                </tr>
                <tr>
                  <td>Used value</td>
                  <td>{dollars(plan.before.usedValue)}</td>
                  <td>{dollars(plan.after.usedValue)}</td>
                </tr>
                <tr>
                  <td>Lines without a rate (excluded above)</td>
                  <td>{plan.before.unknownRates}</td>
                  <td>{plan.after.unknownRates}</td>
                </tr>
              </OsTable>
            </OsCard>
            <p className="text-xs text-muted-foreground">
              Matched quantities use the accepted estimate’s unit rates in the current plan. Kept
              requirements retain their earlier rates. These values are before estimate factors;
              recorded expenses remain unchanged.
            </p>
          </div>
          <div className="space-y-3">
            <h4 className="font-semibold">Materials after connection</h4>
            {[...plan.accepted, ...plan.kept].map((material) => (
              <OsCard key={material.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h5 className="font-semibold">{material.name}</h5>
                  <span className="text-xs text-muted-foreground">
                    {"carriedFrom" in material ? "Accepted estimate" : "Kept separately"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {material.scope_name ?? "Earlier plan"} · {labelize(material.responsibility)} ·{" "}
                  {dollars(material.unit_cost)} / {material.unit_code}
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <OsField
                    label="Planned"
                    value={`${quantity(material.quantity_required)} ${material.unit_code}`}
                  />
                  <OsField
                    label="Allocated"
                    value={`${quantity(material.quantity_allocated)} ${material.unit_code}`}
                  />
                  <OsField
                    label="Used"
                    value={`${quantity(material.quantity_consumed)} ${material.unit_code}`}
                  />
                </div>
                {"carriedFrom" in material ? (
                  <p className="text-xs text-muted-foreground">
                    {material.carriedFrom.length
                      ? `Progress from: ${material.carriedFrom.map((m) => m.name).join(", ")}. Earlier records stay in Material history.`
                      : "New requirement; allocation starts at zero."}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Remains an additional requirement alongside the accepted plan.
                  </p>
                )}
                {Number(material.quantity_allocated) > Number(material.quantity_required) ? (
                  <p className="text-sm text-accent">
                    Allocation exceeds this planned quantity. The recorded progress will be
                    preserved.
                  </p>
                ) : null}
              </OsCard>
            ))}
            {!plan.accepted.length && !plan.kept.length ? (
              <p className="text-sm text-muted-foreground">
                This budget has no material requirements.
              </p>
            ) : null}
          </div>
          <OsTextarea
            label="Connection notes (optional)"
            value={notes}
            disabled={connect.isPending}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Explain any material matches or additional requirements."
          />
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--os-border)] p-4 text-sm">
            <input
              className="mt-0.5 size-5 shrink-0 accent-orange-500"
              type="checkbox"
              checked={acknowledged}
              disabled={connect.isPending}
              onChange={(e) => setAcknowledged(e.target.checked)}
            />
            <span>
              I reviewed the contract, cost budget, material quantities and rates. Connect this
              accepted budget to {preview.project.name} and retain the earlier plan in history.
            </span>
          </label>
          {connect.error ? (
            <p role="alert" className="text-sm text-destructive">
              {connect.error.message}
            </p>
          ) : null}
          <OsActions>
            <OsButton
              disabled={!acknowledged || connect.isPending}
              onClick={() => {
                onPendingChange(true);
                connect.mutate();
              }}
            >
              {connect.isPending ? "Connecting budget…" : "Confirm and connect budget"}
            </OsButton>
            {current.length ? (
              <OsButton
                variant="ghost"
                disabled={connect.isPending}
                onClick={() => changeStep(false)}
              >
                Back to material matches
              </OsButton>
            ) : null}
          </OsActions>
        </>
      ) : null}
    </div>
  );
}
