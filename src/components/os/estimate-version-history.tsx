import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";

import {
  buildEstimateInput,
  useVersionDetail,
  type EstimateVersionRow,
} from "@/lib/estimating/data";
import { calcEstimate, type EstimateResult } from "@/lib/estimating/calc";
import { COMMERCIAL_CLASS_LABELS, VERSION_STATUS_LABELS, type CommercialClass } from "@/lib/estimating/types";
import { OsCard, OsPill } from "@/components/os/os-ui";
import { OsButton, OsSelect } from "@/components/os/os-form";

function money2(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(value);
}

const PROPOSAL_STATUSES = ["APPROVED", "SENT", "ACCEPTED"];

export function canProposal(status: string) {
  return PROPOSAL_STATUSES.includes(status);
}

function statusLabel(status: string) {
  return VERSION_STATUS_LABELS[status as keyof typeof VERSION_STATUS_LABELS] ?? status;
}

type VersionSummary = {
  version: EstimateVersionRow;
  result: EstimateResult;
  scopes: { id: string; name: string; commercialClass: string; selected: boolean; dpgCost: number }[];
};

function useVersionSummary(version: EstimateVersionRow | undefined): VersionSummary | null {
  const { data: detail } = useVersionDetail(version?.id);
  return useMemo(() => {
    if (!version || !detail) return null;
    const input = buildEstimateInput(
      detail.scopes as never,
      detail.lines,
      detail.factorApps as never,
      Number(version.selling_price) || 0,
    );
    const result = calcEstimate(input);
    const includedIds = input.includedOptionalScopeIds ?? [];
    return {
      version,
      result,
      scopes: result.scopes.map((item) => ({
        id: item.scope.id,
        name: item.scope.name,
        commercialClass: item.scope.commercialClass,
        selected:
          item.scope.commercialClass === "OPTIONAL" || item.scope.commercialClass === "ALTERNATE"
            ? includedIds.includes(item.scope.id)
            : true,
        dpgCost: item.dpgCost,
      })),
    };
  }, [version, detail]);
}

function DiffRow({ label, a, b, format }: { label: string; a: number; b: number; format?: (v: number) => string }) {
  const fmt = format ?? money2;
  const changed = Math.abs(a - b) > 0.004;
  return (
    <tr className="border-b border-[var(--os-border)]/50 last:border-0">
      <td className="py-2 text-muted-foreground">{label}</td>
      <td className={`py-2 text-right ${changed ? "text-accent" : ""}`}>{fmt(a)}</td>
      <td className={`py-2 text-right ${changed ? "text-accent" : ""}`}>{fmt(b)}</td>
    </tr>
  );
}

export function EstimateVersionHistory({
  versions,
  currentVersionId,
  onOpenVersion,
}: {
  versions: EstimateVersionRow[];
  currentVersionId: string | undefined;
  onOpenVersion: (versionId: string) => void;
}) {
  const [compareA, setCompareA] = useState<string>("");
  const [compareB, setCompareB] = useState<string>("");

  const versionA = versions.find((v) => v.id === compareA);
  const versionB = versions.find((v) => v.id === compareB);
  const summaryA = useVersionSummary(versionA);
  const summaryB = useVersionSummary(versionB);
  const compareReady = Boolean(versionA && versionB && versionA.id !== versionB.id);

  const scopeNames = useMemo(() => {
    const names = new Map<string, { name: string; commercialClass: string }>();
    for (const summary of [summaryA, summaryB]) {
      for (const scope of summary?.scopes ?? []) names.set(scope.name, { name: scope.name, commercialClass: scope.commercialClass });
    }
    return [...names.values()];
  }, [summaryA, summaryB]);

  return (
    <OsCard className="mb-5">
      <h2 className="display mb-4 text-xl">Version history</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--os-border)]">
              {["Version", "Status", "Selling price", "Projected cost", "Margin", "Created", ""].map((h) => (
                <th key={h} className="px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => {
              const source = versions.find((candidate) => candidate.id === v.source_version_id);
              return (
                <tr key={v.id} className={`border-b border-[var(--os-border)]/50 align-top last:border-0 ${v.id === currentVersionId ? "bg-accent/5" : ""}`}>
                  <td className="px-2 py-2.5">
                    <span className="text-foreground">v{v.version_number}</span>
                    {source ? <span className="ml-2 text-xs text-muted-foreground">from v{source.version_number}</span> : null}
                    {v.revision_reason ? <p className="mt-1 max-w-56 text-xs text-muted-foreground">{v.revision_reason}</p> : null}
                  </td>
                  <td className="px-2 py-2.5"><OsPill label={statusLabel(v.status)} tone={v.status === "ACCEPTED" ? "good" : v.status === "REJECTED" ? "warn" : "muted"} /></td>
                  <td className="px-2 py-2.5">{money2(Number(v.selling_price) || 0)}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">{money2(Number(v.projected_cost) || 0)}</td>
                  <td className="px-2 py-2.5 text-muted-foreground">{Number(v.projected_margin || 0).toFixed(2)}%</td>
                  <td className="px-2 py-2.5 text-muted-foreground">{new Date(v.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td className="px-2 py-2.5">
                    <div className="flex justify-end gap-2">
                      {v.id !== currentVersionId ? (
                        <button onClick={() => onOpenVersion(v.id)} className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-accent">Open</button>
                      ) : (
                        <span className="text-[10px] uppercase tracking-[0.12em] text-accent">Viewing</span>
                      )}
                      {canProposal(v.status) ? (
                        <Link to="/os/proposal/$versionId" params={{ versionId: v.id }} className="text-[10px] uppercase tracking-[0.12em] text-accent hover:underline">
                          Proposal
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {versions.length > 1 ? (
        <div className="mt-5 border-t border-[var(--os-border)] pt-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Compare versions</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <OsSelect label="Version A" value={compareA} onChange={(e) => setCompareA(e.target.value)}>
              <option value="">Select a version</option>
              {versions.map((v) => <option key={v.id} value={v.id}>v{v.version_number} — {statusLabel(v.status)}</option>)}
            </OsSelect>
            <OsSelect label="Version B" value={compareB} onChange={(e) => setCompareB(e.target.value)}>
              <option value="">Select a version</option>
              {versions.map((v) => <option key={v.id} value={v.id}>v{v.version_number} — {statusLabel(v.status)}</option>)}
            </OsSelect>
          </div>

          {compareReady && summaryA && summaryB ? (
            <div className="mt-4 space-y-4">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--os-border)]">
                    <th className="py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground" />
                    <th className="py-2 text-right text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">v{summaryA.version.version_number}</th>
                    <th className="py-2 text-right text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">v{summaryB.version.version_number}</th>
                  </tr>
                </thead>
                <tbody>
                  <DiffRow label="Base scopes" a={summaryA.result.baseScopeCost} b={summaryB.result.baseScopeCost} />
                  <DiffRow label="Direct cost" a={summaryA.result.directCost} b={summaryB.result.directCost} />
                  <DiffRow label="Project factors" a={summaryA.result.projectFactorAmount} b={summaryB.result.projectFactorAmount} />
                  <DiffRow label="Projected cost" a={summaryA.result.projectedCost} b={summaryB.result.projectedCost} />
                  <DiffRow label="Selling price" a={summaryA.result.sellingPrice} b={summaryB.result.sellingPrice} />
                  <DiffRow label="Projected profit" a={summaryA.result.projectedProfit} b={summaryB.result.projectedProfit} />
                  <DiffRow label="Margin" a={summaryA.result.marginPercent} b={summaryB.result.marginPercent} format={(v) => `${v.toFixed(2)}%`} />
                  <DiffRow label="Markup" a={summaryA.result.markupPercent} b={summaryB.result.markupPercent} format={(v) => `${v.toFixed(2)}%`} />
                </tbody>
              </table>

              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Scopes</p>
                <table className="mt-2 w-full text-left text-sm">
                  <tbody>
                    {scopeNames.map((scope) => {
                      const a = summaryA.scopes.find((s) => s.name === scope.name);
                      const b = summaryB.scopes.find((s) => s.name === scope.name);
                      const changed = (a?.dpgCost ?? 0) !== (b?.dpgCost ?? 0) || !a || !b || a.selected !== b.selected;
                      return (
                        <tr key={scope.name} className="border-b border-[var(--os-border)]/50 last:border-0">
                          <td className="py-2">
                            <span className="text-foreground">{scope.name}</span>
                            <span className="ml-2 text-xs text-muted-foreground">{COMMERCIAL_CLASS_LABELS[scope.commercialClass as CommercialClass] ?? scope.commercialClass}</span>
                          </td>
                          <td className={`py-2 text-right ${changed ? "text-accent" : "text-muted-foreground"}`}>
                            {a ? `${money2(a.dpgCost)}${a.selected ? " · selected" : ""}` : "—"}
                          </td>
                          <td className={`py-2 text-right ${changed ? "text-accent" : "text-muted-foreground"}`}>
                            {b ? `${money2(b.dpgCost)}${b.selected ? " · selected" : ""}` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">Rows in orange differ between the two versions.</p>
            </div>
          ) : compareReady ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading comparison…</p>
          ) : null}
        </div>
      ) : null}

      {versions.length <= 1 ? (
        <p className="mt-3 text-xs text-muted-foreground">Create a revision to start building this estimate's history. Locked versions stay exactly as approved.</p>
      ) : null}
    </OsCard>
  );
}

/** Proposal action for the workspace header — rendered only for proposal-ready versions. */
export function ProposalLink({ version }: { version: EstimateVersionRow }) {
  if (!canProposal(version.status)) return null;
  return (
    <Link to="/os/proposal/$versionId" params={{ versionId: version.id }}>
      <OsButton variant="ghost">Proposal</OsButton>
    </Link>
  );
}
