import type { OriginalBudget } from "@/lib/project-materials";
import { buildEstimateInput, type FactorAppRow, type ScopeRow } from "@/lib/estimating/input";
import type { EstimateCostLineRow } from "@/lib/estimating/data";
import { calcEstimate, isScopePriced } from "@/lib/estimating/calc";
import { OsCard, OsField, OsPill, labelize, money, shortDate } from "./os-ui";
import { OsActionLink, OsActions } from "./os-actions";

export function ProjectBudget({
  budget,
  showScopes = false,
}: {
  budget: OriginalBudget;
  showScopes?: boolean;
}) {
  const snapshot = budget.snapshot as unknown as {
    estimate: { name: string; estimate_code: string };
    version: { version_number: number };
    scopes: ScopeRow[];
    lines: EstimateCostLineRow[];
    factors: FactorAppRow[];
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
        </OsActions>
      </OsCard>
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
