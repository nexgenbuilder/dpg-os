import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";

import {
  buildEstimateInput,
  useEstimatingCatalog,
  useProposalSource,
  useVersionDetail,
} from "@/lib/estimating/data";
import { buildProposal, type ProposalMeta } from "@/lib/estimating/proposal";
import { VERSION_STATUS_LABELS } from "@/lib/estimating/types";
import { OsButton } from "@/components/os/os-form";
import logoAsset from "@/assets/dpg-logo-black.png.asset.json";

export const Route = createFileRoute("/_authenticated/os/proposal/$versionId")({
  head: () => ({ meta: [{ title: "Proposal — DPG OS" }, { name: "robots", content: "noindex" }] }),
  component: ProposalPage,
});

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function ProposalPage() {
  const { versionId } = Route.useParams();
  const { data: source, isLoading, error: sourceError } = useProposalSource(versionId);
  const { data: detail, error: detailError } = useVersionDetail(versionId);
  const { data: catalog, error: catalogError } = useEstimatingCatalog();
  const included = useMemo(
    () => (detail?.scopes ?? []).filter((scope) => scope.is_selected).map((scope) => scope.id),
    [detail],
  );

  const proposal = useMemo(() => {
    if (!source?.version || !detail) return null;
    const input = buildEstimateInput(
      detail.scopes as never,
      detail.lines,
      detail.factorApps as never,
      Number(source.version.selling_price) || 0,
      included,
    );
    const estimate = source.estimate;
    const contact = estimate?.["contact"] as { first_name?: string; last_name?: string } | null;
    const company = estimate?.["company"] as { name?: string } | null;
    const property = estimate?.["property"] as {
      address?: string;
      city?: string;
      state?: string;
      postal_code?: string;
    } | null;

    const meta: ProposalMeta = {
      estimateCode: (estimate?.["estimate_code"] as string) ?? "",
      estimateName: (estimate?.["name"] as string) ?? "",
      versionNumber: source.version.version_number,
      status: source.version.status,
      preparedFor:
        company?.name ??
        [contact?.first_name, contact?.last_name].filter(Boolean).join(" ") ??
        "Prepared for — add a client to this estimate",
      propertyAddress: property
        ? [property.address, property.city, property.state, property.postal_code]
            .filter(Boolean)
            .join(", ")
        : "",
      date: new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
      customerDescriptions: Object.fromEntries(
        (
          detail.scopes as unknown as {
            id: string;
            customer_description: string | null;
            description: string | null;
          }[]
        ).map((s) => [s.id, s.customer_description ?? ""]),
      ),
      allowanceDescriptions: detail.lines
        .filter((l) => l.line_type === "ALLOWANCE")
        .map((l) => ({
          scopeId: l.scope_id,
          description: l.description,
          amount: Number(l.allowance_amount),
        })),
      // Frozen branding captured at approval wins over current settings, so a
      // reprint matches the document the customer received.
      branding: (source.version.proposal_branding ?? catalog?.branding ?? {}) as Record<
        string,
        unknown
      >,
    };
    return buildProposal(input, meta);
  }, [source, detail, catalog, included]);

  if (sourceError || detailError || catalogError)
    return <p role="alert">{(sourceError ?? detailError ?? catalogError)?.message}</p>;
  if (!isLoading && !source) return <p>Estimate version not found.</p>;
  if (isLoading || !proposal) {
    return <div className="p-8 text-sm text-muted-foreground">Loading proposal…</div>;
  }

  return (
    <div className="pb-16">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Customer-facing proposal
          </p>
          <p className="text-sm text-foreground">
            {proposal.estimateName} · v{proposal.versionNumber} ·{" "}
            {VERSION_STATUS_LABELS[proposal.status as keyof typeof VERSION_STATUS_LABELS] ??
              proposal.status}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Internal costs, rates, vendors, subcontractors, factors and margins are never shown on
            this document.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/os/estimating/$id"
            params={{ id: (source?.version.estimate_id as string) ?? "" }}
          >
            <OsButton variant="ghost">Back to bid</OsButton>
          </Link>
          <OsButton
            disabled={!["APPROVED", "SENT", "ACCEPTED"].includes(proposal.status)}
            onClick={() => window.print()}
          >
            Print / save as PDF
          </OsButton>
        </div>
      </div>

      {proposal.options.length > 0 && (
        <div className="no-print mb-6 rounded-sm border border-[var(--os-border)] bg-[var(--os-surface)] p-4">
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Selected options — edit in Bid Development
          </p>
          <div className="mt-3 flex flex-wrap gap-4">
            {proposal.options.map((option) => (
              <label key={option.id} className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={included.includes(option.id)} disabled />
                {option.name} — {money(option.price)}
              </label>
            ))}
          </div>
        </div>
      )}

      <article className="proposal-sheet mx-auto max-w-[850px] rounded-sm p-12 shadow-2xl">
        <header className="proposal-header flex items-start justify-between gap-6 border-b pb-6 proposal-rule">
          <div className="flex items-start gap-4">
            <img
              src={proposal.branding.logoUrl ?? logoAsset.url}
              alt={proposal.branding.companyName}
              className="h-12 max-w-56 object-contain"
            />
            <div>
              <p className="display text-2xl leading-none tracking-wide">
                {proposal.branding.companyName}
              </p>
              <p className="mt-2 text-xs proposal-muted">{proposal.branding.address}</p>
              <p className="text-xs proposal-muted">
                {proposal.branding.phone} · {proposal.branding.email} · {proposal.branding.website}
              </p>
              <p className="text-xs proposal-muted">{proposal.branding.license}</p>
            </div>
          </div>
          <div className="text-right text-xs proposal-muted">
            <p className="text-[10px] uppercase tracking-[0.18em]">Proposal</p>
            <p className="mt-1 text-sm font-semibold text-[#14120f]">{proposal.estimateCode}</p>
            <p>Version {proposal.versionNumber}</p>
            <p>{proposal.date}</p>
            <p>Valid {proposal.branding.validityDays} days</p>
          </div>
        </header>

        <section className="mt-8">
          <p className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Prepared for</p>
          <p className="mt-1 text-lg">{proposal.preparedFor}</p>
          {proposal.propertyAddress && (
            <p className="text-sm proposal-muted">{proposal.propertyAddress}</p>
          )}
          <h1 className="display mt-6 text-3xl leading-tight">{proposal.estimateName}</h1>
        </section>

        <section className="mt-10">
          <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Scope of work</h2>
          <div className="mt-4 divide-y proposal-rule border-t border-b proposal-rule">
            {proposal.baseScopes.map((scope) => (
              <div key={scope.id} className="flex items-start justify-between gap-8 py-4">
                <div>
                  <p className="font-semibold">{scope.name}</p>
                  {scope.description && (
                    <p className="mt-1 text-sm proposal-muted">{scope.description}</p>
                  )}
                  <p className="mt-1 text-xs proposal-muted">
                    {new Intl.NumberFormat("en-US").format(scope.quantity)} {scope.unitCode}
                  </p>
                </div>
                <p className="whitespace-nowrap font-semibold">{money(scope.price)}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-[0.18em] proposal-muted">
              Base contract price
            </p>
            <p className="display text-2xl">{money(proposal.baseContractPrice)}</p>
          </div>
        </section>

        {proposal.options.length > 0 && (
          <section className="mt-10">
            <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Options</h2>
            <div className="mt-3 divide-y proposal-rule border-t border-b proposal-rule">
              {proposal.options.map((option) => (
                <div key={option.id} className="flex items-start justify-between gap-8 py-3">
                  <div>
                    <p className="font-semibold">
                      {option.name}
                      {proposal.selectedOptionIds.includes(option.id) && (
                        <span className="ml-2 text-[10px] uppercase tracking-[0.18em] text-accent">
                          Included
                        </span>
                      )}
                    </p>
                    {option.description && (
                      <p className="mt-1 text-sm proposal-muted">{option.description}</p>
                    )}
                  </div>
                  <p className="whitespace-nowrap font-semibold">{money(option.price)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {proposal.alternates.length > 0 && (
          <section className="mt-10">
            <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Alternates</h2>
            <div className="mt-3 divide-y proposal-rule border-t border-b proposal-rule">
              {proposal.alternates.map((alternate) => (
                <div key={alternate.id} className="flex items-start justify-between gap-8 py-3">
                  <div>
                    <p className="font-semibold">{alternate.name}</p>
                    {alternate.description && (
                      <p className="mt-1 text-sm proposal-muted">{alternate.description}</p>
                    )}
                  </div>
                  <p className="whitespace-nowrap font-semibold">{money(alternate.price)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {proposal.allowances.length > 0 && (
          <section className="mt-10">
            <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Allowances</h2>
            <p className="mt-2 text-sm proposal-muted">
              Allowances are budgeted amounts for selections not yet finalized. Final selections are
              reconciled against these amounts.
            </p>
            <div className="mt-3 divide-y proposal-rule border-t border-b proposal-rule">
              {proposal.allowances.map((allowance, index) => (
                <div key={index} className="flex items-center justify-between gap-8 py-3">
                  <p>
                    {allowance.description}
                    <span className="ml-2 text-xs proposal-muted">{allowance.scopeName}</span>
                  </p>
                  <p className="whitespace-nowrap font-semibold">{money(allowance.amount)}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {proposal.exclusions.length > 0 && (
          <section className="mt-10">
            <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Not included</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm proposal-muted">
              {proposal.exclusions.map((exclusion) => (
                <li key={exclusion}>{exclusion}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-10 border-t pt-6 proposal-rule">
          <div className="flex items-center justify-between">
            <p className="text-[10px] uppercase tracking-[0.18em] proposal-muted">
              Total as presented
            </p>
            <p className="display text-3xl">{money(proposal.totalPresentedPrice)}</p>
          </div>
          <p className="mt-6 text-xs proposal-muted">{proposal.branding.paymentTerms}</p>
          <p className="mt-2 text-xs proposal-muted">{proposal.branding.terms}</p>
        </section>

        <section className="mt-12 grid grid-cols-2 gap-10">
          <div>
            <div className="h-10 border-b proposal-rule" />
            <p className="mt-2 text-xs proposal-muted">Client signature / date</p>
          </div>
          <div>
            <div className="h-10 border-b proposal-rule" />
            <p className="mt-2 text-xs proposal-muted">{proposal.branding.companyName} / date</p>
          </div>
        </section>
      </article>
    </div>
  );
}
