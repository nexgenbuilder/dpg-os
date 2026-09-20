import { applyFactors, calcEstimate, isScopePriced, priceFromMarkup, round2 } from "./calc";
import type { EstimateInput, FactorInput } from "./types";

/**
 * Customer-safe proposal model.
 *
 * Nothing in these types may carry internal cost information: no unit costs,
 * vendor or subcontractor names, labor rates, factors, margins, markups or
 * projected cost. Only whitelisted fields are copied out of the estimate.
 */
export type ProposalScope = {
  id: string;
  name: string;
  /** Customer-facing narrative; falls back to the internal-safe short description. */
  description: string;
  quantity: number;
  unitCode: string;
  price: number;
};

export type ProposalAllowance = {
  scopeName: string;
  description: string;
  amount: number;
};

export type Proposal = {
  estimateCode: string;
  estimateName: string;
  versionNumber: number;
  status: string;
  preparedFor: string;
  propertyAddress: string;
  date: string;
  baseScopes: ProposalScope[];
  baseContractPrice: number;
  options: ProposalScope[];
  alternates: ProposalScope[];
  exclusions: string[];
  allowances: ProposalAllowance[];
  selectedOptionIds: string[];
  /** Base contract price plus any options selected into this presentation. */
  totalPresentedPrice: number;
  branding: {
    logoUrl?: string;
    companyName: string;
    license: string;
    phone: string;
    email: string;
    website: string;
    address: string;
    terms: string;
    paymentTerms: string;
    validityDays: number;
  };
};

export type ProposalMeta = {
  estimateCode: string;
  estimateName: string;
  versionNumber: number;
  status: string;
  preparedFor: string;
  propertyAddress: string;
  date: string;
  customerDescriptions: Record<string, string>;
  allowanceDescriptions: { scopeId: string; description: string; amount: number }[];
  branding: Record<string, unknown>;
};

/** The selling price a given direct cost carries at the estimate's markup. */
export function priceForCost(
  directCost: number,
  projectFactors: FactorInput[],
  markupPercent: number,
): number {
  const withFactors = applyFactors(round2(directCost), projectFactors).amount;
  return priceFromMarkup(withFactors, markupPercent);
}

function brandingString(branding: Record<string, unknown>, key: string, fallback: string): string {
  const value = branding[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

/** Only HTTPS and same-origin asset paths may appear on a proposal. */
export function proposalLogoUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const url = value.trim();
  if (/^\/(?!\/)[^\\\s]*$/.test(url)) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password
      ? parsed.href
      : undefined;
  } catch {
    return undefined;
  }
}

/** Capture the resolved, whitelisted values at approval, including the logo URL. */
export function snapshotProposalBranding(
  branding: Record<string, unknown>,
  fallbackLogo = "",
): Record<string, unknown> {
  const resolved = resolveBranding(branding);
  return {
    company_name: resolved.companyName,
    license_number: resolved.license,
    phone: resolved.phone,
    email: resolved.email,
    website: resolved.website,
    address: resolved.address,
    terms: resolved.terms,
    payment_terms: resolved.paymentTerms,
    validity_days: resolved.validityDays,
    logo_url: resolved.logoUrl ?? proposalLogoUrl(fallbackLogo) ?? "",
  };
}

function resolveBranding(branding: Record<string, unknown>): Proposal["branding"] {
  const logoUrl = proposalLogoUrl(branding["logo_url"]);
  const validity = Number(branding["validity_days"] ?? 30);
  return {
    ...(logoUrl ? { logoUrl } : {}),
    companyName: brandingString(branding, "company_name", "DPG Outdoor Living"),
    license: brandingString(branding, "license_number", "License number — set in Admin settings"),
    phone: brandingString(branding, "phone", "Phone — set in Admin settings"),
    email: brandingString(branding, "email", "Email — set in Admin settings"),
    website: brandingString(branding, "website", "dpgoutdoorliving.com"),
    address: brandingString(branding, "address", "Address — set in Admin settings"),
    terms: brandingString(branding, "terms", "Terms and conditions — set in Admin settings."),
    paymentTerms: brandingString(
      branding,
      "payment_terms",
      "Payment terms — set in Admin settings.",
    ),
    validityDays: Number.isFinite(validity) && validity > 0 ? validity : 30,
  };
}

/**
 * Builds the customer-safe proposal from the same estimate input the Bid
 * Development workspace uses, so proposal pricing can never drift from the
 * internal estimate: one engine, one set of numbers.
 */
export function buildProposal(input: EstimateInput, meta: ProposalMeta): Proposal {
  const result = calcEstimate(input);
  const included = input.includedOptionalScopeIds ?? [];

  // Allocate the quoted selling price in cents. Project flat factors are already
  // in the estimate total; applying them separately to each scope duplicates cost.
  const priced = result.scopes.filter((item) => isScopePriced(item.scope, included));
  const totalWeight = priced.reduce((sum, item) => sum + item.dpgCost, 0);
  const cents = Math.round(result.sellingPrice * 100);
  const allocations = priced.map((item, index) => {
    const exact = cents * (totalWeight > 0 ? item.dpgCost / totalWeight : 1 / priced.length);
    return {
      id: item.scope.id,
      index,
      cents: Math.floor(exact),
      remainder: exact - Math.floor(exact),
    };
  });
  const remainder = cents - allocations.reduce((sum, item) => sum + item.cents, 0);
  const ordered = [...allocations].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let index = 0; index < remainder && ordered.length; index++)
    ordered[index % ordered.length]!.cents++;
  const allocatedPrices = new Map(allocations.map((item) => [item.id, item.cents / 100]));
  const priceOf = (scopeId: string) => {
    const allocated = allocatedPrices.get(scopeId);
    if (allocated !== undefined) return allocated;
    // Unselected options show their incremental price at the current effective
    // price/cost ratio. The fixed project charge is incurred only once.
    const withOption = calcEstimate({ ...input, includedOptionalScopeIds: [...included, scopeId] });
    const ratio = result.projectedCost > 0 ? result.sellingPrice / result.projectedCost : 1;
    return round2((withOption.projectedCost - result.projectedCost) * ratio);
  };

  const toProposalScope = (scopeId: string): ProposalScope => {
    const scope = input.scopes.find((s) => s.id === scopeId)!;
    return {
      id: scope.id,
      name: scope.name,
      description: meta.customerDescriptions[scope.id] ?? "",
      quantity: scope.quantity,
      unitCode: scope.unitCode,
      price: priceOf(scope.id),
    };
  };

  const byClass = (klass: string) =>
    input.scopes.filter((s) => s.commercialClass === klass).map((s) => toProposalScope(s.id));

  const baseScopes = byClass("BASE");
  const baseContractPrice = round2(baseScopes.reduce((sum, scope) => sum + scope.price, 0));
  const options = byClass("OPTIONAL");
  const alternates = byClass("ALTERNATE");
  const exclusions = input.scopes
    .filter((s) => s.commercialClass === "EXCLUDED")
    .map((s) => s.name);

  const scopeNames = new Map(input.scopes.map((s) => [s.id, s.name]));
  const allowances: ProposalAllowance[] = meta.allowanceDescriptions.map((a) => ({
    scopeName: scopeNames.get(a.scopeId) ?? "",
    description: a.description,
    amount: round2(a.amount),
  }));

  const selectedOptionPrices = [...options, ...alternates]
    .filter((o) => included.includes(o.id))
    .reduce((total, o) => total + o.price, 0);

  return {
    estimateCode: meta.estimateCode,
    estimateName: meta.estimateName,
    versionNumber: meta.versionNumber,
    status: meta.status,
    preparedFor: meta.preparedFor,
    propertyAddress: meta.propertyAddress,
    date: meta.date,
    baseScopes,
    baseContractPrice,
    options,
    alternates,
    exclusions,
    allowances,
    selectedOptionIds: included,
    totalPresentedPrice: round2(baseContractPrice + selectedOptionPrices),
    branding: resolveBranding(meta.branding),
  };
}
