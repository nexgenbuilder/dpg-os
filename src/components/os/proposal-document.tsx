import type { Proposal } from "@/lib/estimating/proposal";

const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);

export function ProposalDocument({ proposal }: { proposal: Proposal }) {
  return (
    <article className="proposal-sheet mx-auto max-w-[850px] rounded-sm p-6 shadow-2xl sm:p-10 xl:p-12">
      <header className="proposal-header flex flex-col gap-5 border-b pb-6 proposal-rule sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          {proposal.branding.logoUrl ? (
            <img
              src={proposal.branding.logoUrl}
              alt={proposal.branding.companyName}
              className="h-12 max-w-48 object-contain"
            />
          ) : null}
          <div className="min-w-0">
            <p className="display text-2xl leading-none tracking-wide">
              {proposal.branding.companyName}
            </p>
            <p className="mt-2 text-xs proposal-muted">{proposal.branding.address}</p>
            <p className="text-xs proposal-muted">
              {[proposal.branding.phone, proposal.branding.email, proposal.branding.website]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-xs proposal-muted">{proposal.branding.license}</p>
          </div>
        </div>
        <div className="shrink-0 text-left text-xs proposal-muted sm:text-right">
          <p className="text-[10px] uppercase tracking-[0.18em]">Proposal</p>
          <p className="mt-1 text-sm font-semibold proposal-strong">{proposal.estimateCode}</p>
          <p>Version {proposal.versionNumber}</p>
          <p>{proposal.date}</p>
          <p>Valid {proposal.branding.validityDays} days</p>
        </div>
      </header>

      <section className="mt-8">
        <p className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Prepared for</p>
        <p className="mt-1 text-lg">{proposal.preparedFor}</p>
        {proposal.propertyAddress ? (
          <p className="text-sm proposal-muted">{proposal.propertyAddress}</p>
        ) : null}
        <h1 className="display mt-6 text-3xl leading-tight">{proposal.estimateName}</h1>
      </section>

      <section className="proposal-section mt-10">
        <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Scope of work</h2>
        <div className="mt-4 divide-y border-y proposal-rule">
          {proposal.baseScopes.map((scope) => (
            <div
              key={scope.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-6 py-4"
            >
              <div className="min-w-0">
                <p className="font-semibold">{scope.name}</p>
                {scope.description ? (
                  <p className="mt-1 whitespace-pre-wrap text-sm proposal-muted">
                    {scope.description}
                  </p>
                ) : null}
                <p className="mt-1 text-xs proposal-muted">
                  {new Intl.NumberFormat("en-US").format(scope.quantity)} {scope.unitCode}
                </p>
              </div>
              <p className="whitespace-nowrap font-semibold">{money(scope.price)}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-6">
          <p className="text-[10px] uppercase tracking-[0.18em] proposal-muted">
            Base contract price
          </p>
          <p className="display text-2xl">{money(proposal.baseContractPrice)}</p>
        </div>
      </section>

      {proposal.options.length || proposal.alternates.length ? (
        <section className="proposal-section mt-10">
          <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">
            Options & alternates
          </h2>
          <div className="mt-3 divide-y border-y proposal-rule">
            {[...proposal.options, ...proposal.alternates].map((option) => (
              <div
                key={option.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-6 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    {option.name}
                    {proposal.selectedOptionIds.includes(option.id) ? (
                      <span className="ml-2 text-[10px] uppercase tracking-[0.18em] proposal-accent">
                        Included
                      </span>
                    ) : null}
                  </p>
                  {option.description ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm proposal-muted">
                      {option.description}
                    </p>
                  ) : null}
                </div>
                <p className="whitespace-nowrap font-semibold">{money(option.price)}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {proposal.allowances.length ? (
        <section className="proposal-section mt-10">
          <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Allowances</h2>
          <p className="mt-2 text-sm proposal-muted">
            Budgeted amounts for selections not yet finalized.
          </p>
          <div className="mt-3 divide-y border-y proposal-rule">
            {proposal.allowances.map((allowance, index) => (
              <div
                key={`${allowance.scopeName}-${index}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-6 py-3"
              >
                <p>
                  {allowance.description}
                  <span className="ml-2 text-xs proposal-muted">{allowance.scopeName}</span>
                </p>
                <p className="whitespace-nowrap font-semibold">{money(allowance.amount)}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {proposal.exclusions.length ? (
        <section className="proposal-section mt-10">
          <h2 className="text-[10px] uppercase tracking-[0.18em] proposal-muted">Not included</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm proposal-muted">
            {proposal.exclusions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="proposal-section mt-10 border-t pt-6 proposal-rule">
        <div className="flex items-center justify-between gap-6">
          <p className="text-[10px] uppercase tracking-[0.18em] proposal-muted">
            Total as presented
          </p>
          <p className="display text-3xl">{money(proposal.totalPresentedPrice)}</p>
        </div>
        <p className="mt-6 whitespace-pre-wrap text-xs proposal-muted">
          {proposal.branding.paymentTerms}
        </p>
        <p className="mt-2 whitespace-pre-wrap text-xs proposal-muted">{proposal.branding.terms}</p>
      </section>

      <section className="proposal-section mt-12 grid gap-8 sm:grid-cols-2">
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
  );
}
