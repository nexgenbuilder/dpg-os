import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { diffLines } from "@/lib/estimating/bid-changes";
import { ChevronDown, History } from "lucide-react";
import {
  buildEstimateInput,
  useVersionDetail,
  type EstimateVersionRow,
} from "@/lib/estimating/data";
import { calcEstimate, isScopePriced } from "@/lib/estimating/calc";
import {
  COMMERCIAL_CLASS_LABELS,
  LINE_TYPES,
  LINE_TYPE_LABELS,
  VERSION_STATUS_LABELS,
} from "@/lib/estimating/types";
import { pairVersionScopes, type ComparedScope } from "@/lib/estimating/version-comparison";
import { OsPill, shortDate } from "./os-ui";
import { OsButton, OsSelect, OsTable } from "./os-form";
import { OsActions, OsActionButton, OsActionLink } from "./os-actions";

const money2 = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
export const canProposal = (status: string) => ["APPROVED", "SENT", "ACCEPTED"].includes(status);
const statusLabel = (status: string) =>
  VERSION_STATUS_LABELS[status as keyof typeof VERSION_STATUS_LABELS] ?? status;

function useVersionSummary(version: EstimateVersionRow | undefined) {
  const query = useVersionDetail(version?.id);
  const summary = useMemo(() => {
    if (!version || !query.data) return null;
    const detail = query.data;
    const input = buildEstimateInput(
      detail.scopes,
      detail.lines,
      detail.factorApps as never,
      Number(version.selling_price) || 0,
    );
    const result = calcEstimate(input);
    const scopes: ComparedScope[] = result.scopes.map((item) => ({
      id: item.scope.id,
      name: item.scope.name,
      commercialClass: item.scope.commercialClass,
      selected: isScopePriced(item.scope, input.includedOptionalScopeIds ?? []),
      dpgCost: item.dpgCost,
    }));
    const linesByScope = new Map<string, typeof detail.lines>();
    for (const l of detail.lines) linesByScope.set(l.scope_id, [...(linesByScope.get(l.scope_id) ?? []), l]);
    return { version, result, scopes, linesByScope };
  }, [version, query.data]);
  return { ...query, summary };
}

function DiffRow({
  label,
  a,
  b,
  percent = false,
}: {
  label: string;
  a: number;
  b: number;
  percent?: boolean;
}) {
  const format = percent ? (value: number) => `${value.toFixed(2)}%` : money2;
  const changed = Math.abs(a - b) > 0.004;
  return (
    <tr className="border-b border-[var(--os-border)] last:border-0">
      <td>{label}</td>
      <td
        data-label="Earlier version"
        className={changed ? "text-accent" : "text-muted-foreground"}
      >
        {format(a)}
      </td>
      <td data-label="Compare with" className={changed ? "text-accent" : "text-muted-foreground"}>
        {format(b)}
      </td>
    </tr>
  );
}

export function EstimateVersionHistory({
  versions,
  currentVersionId,
  onOpenVersion,
  canRestore = false,
}: {
  versions: EstimateVersionRow[];
  currentVersionId: string | undefined;
  onOpenVersion: (id: string) => void;
  canRestore?: boolean;
}) {
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const a = useVersionSummary(versions.find((version) => version.id === compareA));
  const b = useVersionSummary(versions.find((version) => version.id === compareB));
  const ready = !!compareA && !!compareB && compareA !== compareB;
  const qc = useQueryClient();
  const restore = useMutation({
    mutationFn: async (source: EstimateVersionRow) => {
      const { data, error } = await supabase.rpc("clone_estimate_revision", {
        _source_version_id: source.id,
        _revision_reason: `Draft started from v${source.version_number} (comparison)`,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (id) => {
      void qc.invalidateQueries();
      onOpenVersion(id);
    },
  });
  const pairs = pairVersionScopes(a.summary?.scopes ?? [], b.summary?.scopes ?? []);
  const scopeLabel = (scope: ComparedScope | undefined) =>
    scope
      ? `${money2(scope.dpgCost)} · ${COMMERCIAL_CLASS_LABELS[scope.commercialClass]} · ${scope.selected ? "Included" : "Not included"}`
      : "Not in this version";
  return (
    <details className="group/history mb-5 rounded-xl border border-[var(--os-border)] bg-[var(--os-card)]">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 p-5 [&::-webkit-details-marker]:hidden">
        <History aria-hidden="true" className="h-5 w-5 text-accent" />
        <span className="flex-1">
          <span className="block text-sm font-semibold">Version history & comparison</span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {versions.length} {versions.length === 1 ? "version" : "versions"} · Open earlier
            versions and compare changes
          </span>
        </span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 group-open/history:rotate-180" />
      </summary>
      <div className="border-t border-[var(--os-border)] p-5">
        <OsTable
          head={[
            "Version",
            "Status",
            "Quoted price",
            "Projected cost",
            "Margin",
            "Created",
            "Actions",
          ]}
        >
          {versions.map((version) => {
            const source = versions.find((item) => item.id === version.source_version_id);
            return (
              <tr key={version.id} className="border-b border-[var(--os-border)] last:border-0">
                <td>
                  <span>v{version.version_number}</span>
                  {source ? (
                    <span className="ml-2 text-xs text-muted-foreground">
                      from v{source.version_number}
                    </span>
                  ) : null}
                  {version.revision_reason ? (
                    <p className="mt-1 text-xs text-muted-foreground">{version.revision_reason}</p>
                  ) : null}
                </td>
                <td>
                  <OsPill
                    label={statusLabel(version.status)}
                    tone={version.status === "ACCEPTED" ? "good" : "muted"}
                  />
                </td>
                <td>{money2(Number(version.selling_price))}</td>
                <td>{money2(Number(version.projected_cost))}</td>
                <td>{Number(version.projected_margin).toFixed(2)}%</td>
                <td>{shortDate(version.created_at)}</td>
                <td>
                  <OsActions>
                    <OsActionButton
                      action="open"
                      disabled={version.id === currentVersionId}
                      onClick={() => onOpenVersion(version.id)}
                    >
                      {version.id === currentVersionId ? "Viewing" : "Open version"}
                    </OsActionButton>
                    {canProposal(version.status) ? (
                      <OsActionLink to="/os/proposal/$versionId" params={{ versionId: version.id }}>
                        View proposal
                      </OsActionLink>
                    ) : null}
                  </OsActions>
                </td>
              </tr>
            );
          })}
        </OsTable>
        {versions.length > 1 ? (
          <section className="mt-5 border-t border-[var(--os-border)] pt-5">
            <h3 className="font-semibold">Compare versions</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <OsSelect
                label="Earlier version"
                value={compareA}
                onChange={(event) => setCompareA(event.target.value)}
              >
                <option value="">Choose a version</option>
                {versions.map((version) => (
                  <option key={version.id} value={version.id}>
                    v{version.version_number} · {statusLabel(version.status)}
                  </option>
                ))}
              </OsSelect>
              <OsSelect
                label="Compare with"
                value={compareB}
                onChange={(event) => setCompareB(event.target.value)}
              >
                <option value="">Choose a version</option>
                {versions.map((version) => (
                  <option key={version.id} value={version.id}>
                    v{version.version_number} · {statusLabel(version.status)}
                  </option>
                ))}
              </OsSelect>
            </div>
            {compareA && compareA === compareB ? (
              <p className="mt-3 text-sm text-muted-foreground">Choose two different versions.</p>
            ) : null}
            {ready && (a.error || b.error) ? (
              <div role="alert" className="mt-4">
                <p className="text-sm text-destructive">
                  The comparison could not be loaded. {a.error?.message ?? b.error?.message}
                </p>
                <OsButton
                  variant="ghost"
                  className="mt-3"
                  onClick={() => {
                    void a.refetch();
                    void b.refetch();
                  }}
                >
                  Retry comparison
                </OsButton>
              </div>
            ) : ready && a.summary && b.summary ? (
              <div className="mt-4 space-y-5">
                <OsTable
                  head={[
                    "Measure",
                    `v${a.summary.version.version_number}`,
                    `v${b.summary.version.version_number}`,
                  ]}
                >
                  {LINE_TYPES.map((type) => (
                    <DiffRow
                      key={type}
                      label={LINE_TYPE_LABELS[type]}
                      a={a.summary!.result.byCategory[type]}
                      b={b.summary!.result.byCategory[type]}
                    />
                  ))}
                  <DiffRow
                    label="Scope factors"
                    a={a.summary.result.scopeFactorAmount}
                    b={b.summary.result.scopeFactorAmount}
                  />
                  <DiffRow
                    label="Direct cost"
                    a={a.summary.result.directCost}
                    b={b.summary.result.directCost}
                  />
                  <DiffRow
                    label="Project factors"
                    a={a.summary.result.projectFactorAmount}
                    b={b.summary.result.projectFactorAmount}
                  />
                  <DiffRow
                    label="Projected cost"
                    a={a.summary.result.projectedCost}
                    b={b.summary.result.projectedCost}
                  />
                  <DiffRow
                    label="Selling price"
                    a={a.summary.result.sellingPrice}
                    b={b.summary.result.sellingPrice}
                  />
                  <DiffRow
                    label="Projected profit"
                    a={a.summary.result.projectedProfit}
                    b={b.summary.result.projectedProfit}
                  />
                  <DiffRow
                    label="Margin"
                    a={a.summary.result.marginPercent}
                    b={b.summary.result.marginPercent}
                    percent
                  />
                  <DiffRow
                    label="Markup"
                    a={a.summary.result.markupPercent}
                    b={b.summary.result.markupPercent}
                    percent
                  />
                </OsTable>
                <h3 className="font-semibold">Scope changes</h3>
                <OsTable
                  head={[
                    "Scope",
                    `v${a.summary.version.version_number}`,
                    `v${b.summary.version.version_number}`,
                  ]}
                >
                  {pairs.map((pair) => {
                    const changed =
                      !pair.a ||
                      !pair.b ||
                      pair.a.dpgCost !== pair.b.dpgCost ||
                      pair.a.selected !== pair.b.selected ||
                      pair.a.commercialClass !== pair.b.commercialClass;
                    return (
                      <tr
                        key={pair.key}
                        className="border-b border-[var(--os-border)] last:border-0"
                      >
                        <td>
                          {pair.name}
                          {pair.occurrence > 1 ? ` (${pair.occurrence})` : ""}
                          {changed ? (
                            <span className="ml-2 text-xs text-accent">Changed</span>
                          ) : null}
                        </td>
                        <td className={changed ? "text-accent" : "text-muted-foreground"}>
                          {scopeLabel(pair.a)}
                        </td>
                        <td className={changed ? "text-accent" : "text-muted-foreground"}>
                          {scopeLabel(pair.b)}
                        </td>
                      </tr>
                    );
                  })}
                </OsTable>
                <h3 className="font-semibold">Line changes</h3>
                {(() => {
                  const rows = pairs.flatMap((pair) => {
                    const la = pair.a ? (a.summary!.linesByScope.get(pair.a.id) ?? []) : [];
                    const lb = pair.b ? (b.summary!.linesByScope.get(pair.b.id) ?? []) : [];
                    return diffLines(la, lb).map((d, i) => ({ ...d, scope: pair.name, key: `${pair.key}-${i}` }));
                  });
                  if (!rows.length) return <p className="text-sm text-muted-foreground">No line differences.</p>;
                  return (
                    <ul className="space-y-1.5 text-sm">
                      {rows.map((r) => (
                        <li key={r.key} className="rounded-lg border border-[var(--os-border)] p-2">
                          <span className={r.kind === "added" ? "text-accent" : r.kind === "removed" ? "text-destructive" : "text-foreground"}>
                            {r.kind === "added" ? "Added" : r.kind === "removed" ? "Removed" : "Changed"}
                          </span>{" "}
                          · {r.scope} · {r.description}
                          {r.changes.map((c) => (
                            <span key={c.field} className="block text-xs text-muted-foreground">
                              {c.field}: {c.before} → {c.after}
                            </span>
                          ))}
                        </li>
                      ))}
                    </ul>
                  );
                })()}
                {canRestore ? (
                  <div className="flex flex-wrap gap-2">
                    {[a.summary.version, b.summary.version].map((v) => (
                      <OsButton key={v.id} variant="ghost" disabled={restore.isPending} onClick={() => restore.mutate(v)}>
                        Start a draft from v{v.version_number}
                      </OsButton>
                    ))}
                    {restore.error ? <p role="alert" className="text-sm text-destructive">{(restore.error as Error).message}</p> : null}
                  </div>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  Starting a draft copies that version into a new Draft; the original is never changed.
                </p>
                <p className="text-xs text-muted-foreground">
                  Scopes match by name and order among repeated names. Renamed scopes appear
                  separately. Orange values differ between versions.
                </p>
              </div>
            ) : ready ? (
              <p role="status" className="mt-3 text-sm text-muted-foreground">
                Loading comparison…
              </p>
            ) : null}
          </section>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">
            Create a revision when you need to change a locked estimate.
          </p>
        )}
      </div>
    </details>
  );
}

export function ProposalLink({ version }: { version: EstimateVersionRow }) {
  if (!canProposal(version.status))
    return (
      <span className="inline-flex flex-col gap-1">
        <OsActionButton action="open" disabled>
          View proposal
        </OsActionButton>
        <span className="max-w-48 text-xs text-muted-foreground">
          {["DRAFT", "IN_REVIEW"].includes(version.status)
            ? "Available after approval."
            : "Open an approved, sent, or accepted version."}
        </span>
      </span>
    );
  return (
    <OsActionLink to="/os/proposal/$versionId" params={{ versionId: version.id }}>
      View proposal
    </OsActionLink>
  );
}
