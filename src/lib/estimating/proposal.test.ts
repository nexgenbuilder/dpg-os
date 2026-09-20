import { describe, expect, it } from "vitest";

import {
  buildProposal,
  proposalLogoUrl,
  snapshotProposalBranding,
  type ProposalMeta,
} from "./proposal";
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
  projectFactors: [
    {
      id: "f1",
      name: "Overhead",
      factorType: "PERCENTAGE",
      value: 10,
      calculationMode: "ADDITIVE",
      appliesTo: "PROJECT",
    },
  ],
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
      lines: [
        line({
          id: "o1",
          lineType: "ALLOWANCE",
          allowanceAmount: 12000,
          description: "Appliance allowance",
        }),
      ],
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
    // Exact price allocation avoids rounding the effective markup first.
    expect(proposal.baseContractPrice).toBe(121739.13);
    expect(proposal.totalPresentedPrice).toBe(result.sellingPrice);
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
    expect(proposal.totalPresentedPrice).toBeCloseTo(
      proposal.baseContractPrice + proposal.options[0]!.price,
      2,
    );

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
    expect(proposal.allowances).toEqual([
      { scopeName: "Outdoor kitchen", description: "Appliance allowance", amount: 12000 },
    ]);
  });

  it("leaks no internal cost information", () => {
    const serialised = JSON.stringify(buildProposal(input, meta));
    for (const forbidden of [
      "projectedCost",
      "markupPercent",
      "marginPercent",
      "dpgCost",
      "unitCost",
      "wasteFactor",
      "burdenFactor",
      "responsibility",
      "Overhead",
    ]) {
      expect(serialised).not.toContain(forbidden);
    }
  });

  it("falls back to clearly marked branding placeholders", () => {
    const proposal = buildProposal(input, meta);
    expect(proposal.branding.license).toContain("Admin settings");
    expect(proposal.branding.companyName).toBe("DPG Outdoor Living");
  });

  it("uses a frozen branding snapshot exactly as captured at approval", () => {
    const frozen: ProposalMeta = {
      ...meta,
      branding: {
        company_name: "DPG Outdoor Living",
        license_number: "CSLB #123456",
        phone: "(925) 555-0100",
        email: "hello@dpgoutdoorliving.com",
        website: "dpgoutdoorliving.com",
        address: "123 Main Street, Danville, CA",
        terms: "Terms as of approval.",
        payment_terms: "50% deposit.",
        validity_days: 45,
      },
    };
    const proposal = buildProposal(input, frozen);
    expect(proposal.branding).toEqual({
      companyName: "DPG Outdoor Living",
      license: "CSLB #123456",
      phone: "(925) 555-0100",
      email: "hello@dpgoutdoorliving.com",
      website: "dpgoutdoorliving.com",
      address: "123 Main Street, Danville, CA",
      terms: "Terms as of approval.",
      paymentTerms: "50% deposit.",
      validityDays: 45,
    });
    // The snapshot must never carry internal economics onto the document.
    const serialised = JSON.stringify(proposal.branding);
    for (const forbidden of ["margin", "markup", "cost"]) {
      expect(serialised.toLowerCase()).not.toContain(forbidden);
    }
  });

  it("preserves the exact quote with multiple base scopes, a flat factor and a selected alternate", () => {
    const quote = structuredClone(input);
    quote.scopes.push({
      ...quote.scopes[0]!,
      id: "base2",
      lines: [line({ quantity: 1, unitCost: 3333.33 })],
    });
    quote.projectFactors.push({
      id: "permit",
      name: "Permit",
      factorType: "FLAT",
      value: 2500,
      calculationMode: "ADDITIVE",
      appliesTo: "PROJECT",
    });
    quote.includedOptionalScopeIds = ["opt", "alt"];
    quote.sellingPrice = 200000.01;
    const proposal = buildProposal(quote, meta);
    expect(proposal.totalPresentedPrice).toBe(200000.01);
    expect(proposal.baseScopes.reduce((sum, scope) => sum + scope.price, 0)).toBeCloseTo(
      proposal.baseContractPrice,
      2,
    );
    expect(
      proposal.baseContractPrice + proposal.options[0]!.price + proposal.alternates[0]!.price,
    ).toBeCloseTo(200000.01, 2);
  });

  it("does not charge the flat project factor again on an unselected option", () => {
    const quote = structuredClone(input);
    quote.includedOptionalScopeIds = [];
    quote.projectFactors = [
      {
        id: "permit",
        name: "Permit",
        factorType: "FLAT",
        value: 10000,
        calculationMode: "ADDITIVE",
        appliesTo: "PROJECT",
      },
    ];
    quote.sellingPrice = 180000;
    const proposal = buildProposal(quote, meta);
    expect(proposal.baseContractPrice).toBe(180000);
    expect(proposal.options[0]!.price).toBe(24000);
  });
});

describe("proposal branding snapshots", () => {
  it("captures resolved values and logo without copying internal settings", () => {
    const settings = {
      company_name: "Original DPG",
      logo_url: "https://example.com/original.png",
      phone: "555-0100",
      internal_margin: 40,
    };
    const captured = snapshotProposalBranding(settings, "/default.png");
    settings.company_name = "Changed DPG";
    settings.logo_url = "https://example.com/new.png";
    const proposal = buildProposal(input, { ...meta, branding: captured });
    expect(proposal.branding.companyName).toBe("Original DPG");
    expect(proposal.branding.logoUrl).toBe("https://example.com/original.png");
    expect(captured).not.toHaveProperty("internal_margin");
    expect(captured["validity_days"]).toBe(30);
  });
  it("freezes the default asset URL and rejects unsafe logo sources", () => {
    expect(snapshotProposalBranding({}, "/assets/dpg.png")["logo_url"]).toBe("/assets/dpg.png");
    for (const url of [
      "javascript:alert(1)",
      "data:image/svg+xml,bad",
      "//example.com/logo.png",
      "/\\example.com/logo.png",
      "http://example.com/logo.png",
    ])
      expect(proposalLogoUrl(url)).toBeUndefined();
    expect(proposalLogoUrl("https://example.com/logo.png")).toBe("https://example.com/logo.png");
  });
  it("keeps invalid validity periods out of a proposal", () => {
    expect(
      buildProposal(input, { ...meta, branding: { validity_days: -7 } }).branding.validityDays,
    ).toBe(30);
  });
});
