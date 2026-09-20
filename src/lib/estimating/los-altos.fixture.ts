import type { CostLineInput, EstimateInput, ScopeInput } from "./types";

// Fictional acceptance fixture. Never inserts customer or financial records.
const line = (id: string, values: Partial<CostLineInput>): CostLineInput => ({
  id, description: id, lineType: "MATERIAL", responsibility: "DPG", quantity: 1,
  unitCode: "LS", unitCost: 0, wasteFactor: 0, burdenFactor: 0, crewSize: 1,
  duration: 1, allowanceAmount: 0, markupPercent: 0, factors: [], ...values,
});
const scope = (id: string, values: Partial<ScopeInput>): ScopeInput => ({
  id, name: id, quantity: 1, unitCode: "LS", executionMethod: "SELF_PERFORM",
  commercialClass: "BASE", lines: [], factors: [], ...values,
});

export function losAltosEstimate(): EstimateInput {
  return {
    sellingPrice: 200000,
    includedOptionalScopeIds: [],
    projectFactors: [
      { id: "overhead", name: "Overhead", factorType: "PERCENTAGE", value: 8, calculationMode: "ADDITIVE", appliesTo: "PROJECT" },
      { id: "complexity", name: "Complexity", factorType: "PERCENTAGE", value: 5, calculationMode: "COMPOUND", appliesTo: "PROJECT" },
    ],
    scopes: [
      scope("driveway", {
        name: "Paver driveway", quantity: 2400, unitCode: "SQFT",
        lines: [
          line("pavers", { quantity: 2400, unitCode: "SQFT", unitCost: 5.15, wasteFactor: 0.08 }),
          line("installers", { lineType: "LABOR", crewSize: 4, duration: 5, unitCode: "DAY", unitCost: 300, burdenFactor: 0.1 }),
          line("excavator", { lineType: "EQUIPMENT", unitCost: 2400 }),
        ],
        factors: [{ id: "access", name: "Difficult access", factorType: "PERCENTAGE", value: 5, calculationMode: "ADDITIVE", appliesTo: "SCOPE" }],
      }),
      scope("patio", {
        name: "Hybrid patio", executionMethod: "HYBRID", quantity: 800, unitCode: "SQFT",
        lines: [
          line("base-materials", { unitCost: 9000 }),
          line("sub-tile", { responsibility: "SUBCONTRACTOR", quantity: 800, unitCode: "SQFT", unitCost: 9 }),
          line("patio-quote", { lineType: "SUBCONTRACT", unitCost: 18000 }),
        ],
      }),
      scope("pool", { name: "Subcontracted pool", executionMethod: "SUBCONTRACT", lines: [
        line("pool-quote", { lineType: "SUBCONTRACT", unitCost: 60000 }),
        line("pool-materials", { responsibility: "SUBCONTRACTOR", unitCost: 20000 }),
      ] }),
      scope("kitchen", { name: "Outdoor kitchen", lines: [
        line("appliances", { lineType: "ALLOWANCE", allowanceAmount: 12000 }),
        line("kitchen-materials", { unitCost: 4000 }),
        line("kitchen-labor", { lineType: "LABOR", duration: 10, unitCost: 500 }),
      ] }),
      scope("pergola", { name: "Optional pergola", commercialClass: "OPTIONAL", lines: [line("pergola-quote", { lineType: "SUBCONTRACT", unitCost: 10000 })] }),
      scope("lighting", { name: "Alternate lighting", commercialClass: "ALTERNATE", lines: [line("lighting-cost", { unitCost: 4000 })] }),
      scope("furniture", { name: "Owner furniture", commercialClass: "EXCLUDED", lines: [line("furniture-cost", { responsibility: "CUSTOMER", unitCost: 15000 })] }),
    ],
  };
}
