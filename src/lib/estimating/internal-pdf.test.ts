import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { calcEstimate } from "./calc";
import { renderInternalEstimatePdf } from "./internal-pdf";

describe("internal estimate PDF", () => {
  it("renders costs with an INTERNAL title so it can never be mistaken for a proposal", async () => {
    const result = calcEstimate({ sellingPrice: 2000, projectFactors: [], scopes: [{ id: "s", name: "Patio", quantity: 1, unitCode: "LS", executionMethod: "SELF_PERFORM" as never, commercialClass: "BASE", factors: [],
      lines: [{ id: "l", lineType: "MATERIAL", responsibility: "DPG", description: "Pavers", quantity: 100, unitCode: "SQFT", unitCost: 5, wasteFactor: 0, burdenFactor: 0, crewSize: 1, duration: 1, allowanceAmount: 0, markupPercent: 0, factors: [] }] }] });
    const bytes = await renderInternalEstimatePdf({ estimateName: "Test", estimateCode: "E-1", versionNumber: 1, status: "DRAFT", preparedBy: "Dave", generatedAt: "now", result,
      basisByLine: { l: { basis: "VERIFIED", source: "Quote" } }, openQuestions: [{ question: "Gas line?", blocksPricing: true }] });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getTitle()).toContain("INTERNAL");
    expect(doc.getPageCount()).toBeGreaterThan(0);
  });
});
