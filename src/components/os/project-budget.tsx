import { useState } from "react";
import type { OriginalBudget } from "@/lib/project-materials";
import type { ReconciliationHistory } from "@/lib/project-reconciliation";
import { buildEstimateInput, type FactorAppRow, type ScopeRow } from "@/lib/estimating/input";
import type { EstimateCostLineRow } from "@/lib/estimating/data";
import { calcEstimate, isScopePriced } from "@/lib/estimating/calc";
import { OsCard, OsField, OsPill, labelize, money, shortDate } from "./os-ui";
import { OsActionButton, OsActionLink, OsActions } from "./os-actions";
import { OsDialog, OsTable } from "./os-form";

export function ProjectBudget({
  budget,
  showScopes = false,
}: {
  budget: OriginalBudget;
  showScopes?: boolean;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const snapshot = budget.snapshot as unknown as {
    estimate: { name: string; estimate_code: string };
    version: { version_number: number };
    scopes: ScopeRow[];
    lines: EstimateCostLineRow[];
    factors: FactorAppRow[];
    previous_project?: { contract_value: number | null; estimated_cost: number | null };
    reconciliation?: ReconciliationHistory;
  };
  const input = buildEstimateInput(
    snapshot.scopes,
    snapshot.lines,
    snapshot.factors,
    Number(budget.selling_price),
  );
  const result = calcEstimate(input);
  return (
    <div className="space-y-4">
      <OsCard>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Original accepted budget</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {snapshot.estimate.estimate_code} · Version {snapshot.version.version_number} ·
              Created {shortDate(budget.created_at)}
            </p>
          </div>
          <OsPill label="Permanently locked" />
        </div>
        <div className="my-5 grid gap-4 sm:grid-cols-2">
          <OsField label="Original contract" value={money(Number(budget.selling_price))} />
          <OsField label="Original cost budget" value={money(Number(budget.projected_cost))} />
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          Includes the accepted scope, labor, materials, rates and estimating factors. Allocation
          and use are tracked separately in Materials. Approved change orders stay separate from
          this original budget.
        </p>
        <OsActions>
          <OsActionLink to="/os/estimating/$id" params={{ id: budget.estimate_id }}>
            Open estimate history
          </OsActionLink>
          <OsActionLink to="/os/proposal/$versionId" params={{ versionId: budget.version_id }}>
            Open accepted proposal
          </OsActionLink>
          {snapshot.reconciliation ? (
            <OsActionButton action="open" onClick={() => setHistoryOpen(true)}>
              View budget connection history
            </OsActionButton>
          ) : null}
        </OsActions>
      </OsCard>
      {historyOpen && snapshot.reconciliation ? (
        <OsDialog title="Budget connection history" onClose={() => setHistoryOpen(false)}>
          <div className="space-y-5">
            <p className="text-sm text-muted-foreground">
              The project plan below was saved when this accepted budget was connected on{" "}
              {shortDate(budget.created_at)}. Earlier records are permanently retained and excluded
              from current totals when their progress was carried forward.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <OsField
                label="Earlier contract value"
                value={
                  snapshot.previous_project?.contract_value == null
                    ? "Not recorded"
                    : money(snapshot.previous_project.contract_value)
                }
              />
              <OsField
                label="Earlier cost budget"
                value={
                  snapshot.previous_project?.estimated_cost == null
                    ? "Not recorded"
                    : money(snapshot.previous_project.estimated_cost)
                }
              />
            </div>
            <OsTable head={["Earlier material", "Recorded quantities and rate", "Decision"]}>
              {snapshot.reconciliation.previous_materials.map((m) => {
                const decision = snapshot.reconciliation!.decisions.find(
                  (d) => d.material_id === m.id,
                );
                const target = snapshot.lines.find((l) => l.id === decision?.estimate_line_id);
                return (
                  <tr key={m.id}>
                    <td>
                      <p className="font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.scope_name ?? "Earlier plan"} · {labelize(m.responsibility)}
                      </p>
                      {m.notes ? (
                        <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                          {m.notes}
                        </p>
                      ) : null}
                    </td>
                    <td>
                      <p>
                        Planned: {Number(m.quantity_required).toLocaleString()} {m.unit_code}
                      </p>
                      <p>
                        Allocated: {Number(m.quantity_allocated).toLocaleString()} {m.unit_code}
                      </p>
                      <p>
                        Used: {Number(m.quantity_consumed).toLocaleString()} {m.unit_code}
                      </p>
                      <p>
                        Rate:{" "}
                        {m.unit_cost === null
                          ? "Not recorded"
                          : Number(m.unit_cost).toLocaleString("en-US", {
                              style: "currency",
                              currency: "USD",
                            })}
                      </p>
                    </td>
                    <td>
                      {decision?.action === "MATCH"
                        ? `Progress carried to ${target?.description ?? "accepted material"}`
                        : m.is_archived
                          ? "Archived addition retained"
                          : "Kept as a separate requirement"}
                    </td>
                  </tr>
                );
              })}
            </OsTable>
            {!snapshot.reconciliation.previous_materials.length ? (
              <p className="text-sm text-muted-foreground">
                This project had no earlier material records.
              </p>
            ) : null}
            <OsField
              label="Connection notes"
              value={snapshot.reconciliation.notes || "No notes added"}
            />
          </div>
        </OsDialog>
      ) : null}
      {showScopes ? (
        <div className="grid gap-4 md:grid-cols-2">
          {result.scopes.map((s) => (
            <OsCard key={s.scope.id}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">{s.scope.name}</h3>
                <OsPill
                  label={
                    isScopePriced(s.scope, input.includedOptionalScopeIds)
                      ? "Included"
                      : "Not included"
                  }
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <OsField
                  label="Scope quantity"
                  value={`${s.scope.quantity.toLocaleString()} ${s.scope.unitCode}`}
                />
                <OsField label="Execution" value={labelize(s.scope.executionMethod)} />
                <OsField label="Commercial class" value={labelize(s.scope.commercialClass)} />
                <OsField label="DPG scope cost" value={money(s.dpgCost)} />
              </div>
            </OsCard>
          ))}
        </div>
      ) : null}
    </div>
  );
}
