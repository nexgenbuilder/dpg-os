import { describe, expect, it } from "vitest";

import { buildProposal, priceForCost, type ProposalMeta } from "./proposal";
import { calcEstimate } from "./calc";
import type { EstimateInput } from "./types";

function line(over: Partial<EstimateInput["scopes"][number]["lines"][number]> = {}) {
  return {
    id: over.id ?? "l1",
    lineType: over.lineType ?? ("MATERIAL" as const),
    responsibility: over.responsibility ?? ("DPG" as const),
    description: over.description ?? "Line",
    quantity: over.quantity ?? 0,
    unitCode: over.unitCode ?? "EA",
    unitCost: over.unitCost ?? 0,
    wasteFactor: over.wasteFactor ?? 0,
    burdenFactor: over.burdenFactor ?? 0,
    crewSize: over.crewSize ?? 1,
    duration: over.duration ?? 1,
    allowanceAmount: over.allowanceAmount ?? 0,
    markupPercent: over.markupPercent ?? 0,
    selectedActualCost: over.selectedActualCost ?? null,
    factors: over.factors ?? [],
  };
}

const input: EstimateInput = {
  sellingPrice: 140000,
  projectFactors: [{ id: "f1", name: "Overhead", factorType: "PERCENTAGE", value: 10, calculationMode: "ADDITIVE", appliesTo: "PROJECT" }],
  includedOptionalScopeIds: ["opt"],
  scopes: [
    {
      id: "base",
      name: "Paver patio",
      quantity: 2000,
      unitCode: "SQFT",
      executionMethod: "SELF_PERFORM",
      commercialClass: "BASE",
      factors: [],
      lines: [line({ id: "b1", quantity: 2000, unitCost: 40 })],
    },
    {
      id: "opt",
      name: "Outdoor kitchen",
      quantity: 1,
      unitCode: "LS",
      executionMethod: "HYBRID",
      commercialClass: "OPTIONAL",
      factors: [],
      lines: [line({ id: "o1", lineType: "ALLOWANCE", allowanceAmount: 12000, description: "Appliance allowance" })],
    },
    {
      id: "alt",
      name: "Retaining wall",
      quantity: 40,
      unitCode: "LNFT",
      executionMethod: "SELF_PERFORM",
      commercialClass: "ALTERNATE",
      factors: [],
      lines: [line({ id: "a1", quantity: 40, unitCost: 100 })],
    },
    {
      id: "exc",
      name: "Synthetic lawn (by others)",
      quantity: 1000,
      unitCode: "SQFT",
      executionMethod: "SUBCONTRACT",
      commercialClass: "EXCLUDED",
      factors: [],
      lines: [line({ id: "e1", responsibility: "CUSTOMER", quantity: 1000, unitCost: 8 })],
    },
  ],
};

const meta: ProposalMeta = {
  estimateCode: "DPG-E-0001",
  estimateName: "Los Altos",
  versionNumber: 1,
  status: "APPROVED",
  preparedFor: "The Smiths",
  propertyAddress: "18420 Miramonte Road",
  date: "2026-09-19",
  customerDescriptions: { base: "New paver patio and pool deck." },
  allowanceDescriptions: [{ scopeId: "opt", description: "Appliance allowance", amount: 12000 }],
  branding: {},
};

describe("proposal engine", () => {
  it("prices the base contract from the same engine as the estimate", () => {
    const result = calcEstimate(input);
    const proposal = buildProposal(input, meta);
    // Base direct cost 80,000 → +10% overhead = 88,000 → at the estimate markup.
    expect(proposal.baseContractPrice).toBe(priceForCost(80000, input.projectFactors, result.markupPercent));
  });

  it("prices each option and alternate separately without deleting scopes", () => {
    const proposal = buildProposal(input, meta);
    expect(proposal.options.map((o) => o.name)).toEqual(["Outdoor kitchen"]);
    expect(proposal.alternates.map((a) => a.name)).toEqual(["Retaining wall"]);
    expect(proposal.options[0]!.price).toBeGreaterThan(0);
    expect(proposal.alternates[0]!.price).toBeGreaterThan(0);
  });

  it("totals base plus only the options selected into this presentation", () => {
    const proposal = buildProposal(input, meta);
    expect(proposal.totalPresentedPrice).toBeCloseTo(proposal.baseContractPrice + proposal.options[0]!.price, 2);

    const noOptions = buildProposal({ ...input, includedOptionalScopeIds: [] }, meta);
    expect(noOptions.totalPresentedPrice).toBeCloseTo(noOptions.baseContractPrice, 2);
  });

  it("lists excluded scopes as exclusions and never prices them into the contract", () => {
    const proposal = buildProposal(input, meta);
    expect(proposal.exclusions).toEqual(["Synthetic lawn (by others)"]);
    expect(proposal.baseScopes.some((s) => s.name.includes("Synthetic"))).toBe(false);
  });

  it("carries allowances with their original amounts", () => {
    const proposal = buildProposal(input, meta);
    expect(proposal.allowances).toEqual([{ scopeName: "Outdoor kitchen", description: "Appliance allowance", amount: 12000 }]);
  });

  it("leaks no internal cost information", () => {
    const serialised = JSON.stringify(buildProposal(input, meta));
    for (const forbidden of ["projectedCost", "markupPercent", "marginPercent", "dpgCost", "unitCost", "wasteFactor", "burdenFactor", "responsibility", "Overhead"]) {
      expect(serialised).not.toContain(forbidden);
    }
  });

  it("falls back to clearly marked branding placeholders", () => {
    const proposal = buildProposal(input, meta);
    expect(proposal.branding.license).toContain("Admin settings");
    expect(proposal.branding.companyName).toBe("DPG Outdoor Living");
  });
});
