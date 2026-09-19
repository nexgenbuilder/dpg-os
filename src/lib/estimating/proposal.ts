import { applyFactors, calcEstimate, priceFromMarkup, round2 } from "./calc";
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
export function priceForCost(directCost: number, projectFactors: FactorInput[], markupPercent: number): number {
  const withFactors = applyFactors(round2(directCost), projectFactors).amount;
  return priceFromMarkup(withFactors, markupPercent);
}

function brandingString(branding: Record<string, unknown>, key: string, fallback: string): string {
  const value = branding[key];
  return typeof value === "string" && value.trim() ? value : fallback;
}

/**
 * Builds the customer-safe proposal from the same estimate input the Bid
 * Development workspace uses, so proposal pricing can never drift from the
 * internal estimate: one engine, one set of numbers.
 */
export function buildProposal(input: EstimateInput, meta: ProposalMeta): Proposal {
  const result = calcEstimate(input);
  const markup = result.markupPercent;
  const included = input.includedOptionalScopeIds ?? [];

  const priceOf = (scopeId: string) => {
    const scope = result.scopes.find((s) => s.scope.id === scopeId);
    return priceForCost(scope?.dpgCost ?? 0, input.projectFactors, markup);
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

  const byClass = (klass: string) => input.scopes.filter((s) => s.commercialClass === klass).map((s) => toProposalScope(s.id));

  const baseScopes = byClass("BASE");
  const baseContractPrice = priceForCost(result.baseScopeCost, input.projectFactors, markup);
  const options = byClass("OPTIONAL");
  const alternates = byClass("ALTERNATE");
  const exclusions = input.scopes.filter((s) => s.commercialClass === "EXCLUDED").map((s) => s.name);

  const scopeNames = new Map(input.scopes.map((s) => [s.id, s.name]));
  const allowances: ProposalAllowance[] = meta.allowanceDescriptions.map((a) => ({
    scopeName: scopeNames.get(a.scopeId) ?? "",
    description: a.description,
    amount: round2(a.amount),
  }));

  const selectedOptionPrices = options.filter((o) => included.includes(o.id)).reduce((total, o) => total + o.price, 0);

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
    branding: {
      companyName: brandingString(meta.branding, "company_name", "DPG Outdoor Living"),
      license: brandingString(meta.branding, "license_number", "License number — set in Admin settings"),
      phone: brandingString(meta.branding, "phone", "Phone — set in Admin settings"),
      email: brandingString(meta.branding, "email", "Email — set in Admin settings"),
      website: brandingString(meta.branding, "website", "dpgoutdoorliving.com"),
      address: brandingString(meta.branding, "address", "Address — set in Admin settings"),
      terms: brandingString(meta.branding, "terms", "Terms and conditions — set in Admin settings."),
      paymentTerms: brandingString(meta.branding, "payment_terms", "Payment terms — set in Admin settings."),
      validityDays: Number(meta.branding["validity_days"] ?? 30) || 30,
    },
  };
}
