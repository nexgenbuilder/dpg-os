import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  TEMPLATE_BLUEPRINTS,
  buildBlankTemplatePdf,
  nextTemplateVersion,
  type TemplateKey,
} from "./templates";

describe("DPG Library blank PDF templates", () => {
  const keys = Object.keys(TEMPLATE_BLUEPRINTS) as TemplateKey[];

  it("includes all 9 required starter templates", () => {
    expect(keys).toHaveLength(9);
    expect(keys).toEqual(
      expect.arrayContaining([
        "estimate",
        "proposal_contract",
        "design_agreement",
        "work_order",
        "change_order",
        "material_list",
        "invoice",
        "payroll_report",
        "expense_report",
      ]),
    );
  });

  it("generates a valid single-page PDF for every starter template", async () => {
    for (const key of keys) {
      const bytes = await buildBlankTemplatePdf(key, 1);
      expect(bytes.byteLength).toBeGreaterThan(1000);
      const loaded = await PDFDocument.load(bytes);
      expect(loaded.getPageCount()).toBe(1);
      expect(loaded.getTitle()).toContain("v1");
    }
  });

  it("increments version numbers without overwriting history", () => {
    expect(nextTemplateVersion([])).toBe(1);
    expect(nextTemplateVersion([1])).toBe(2);
    expect(nextTemplateVersion([1, 2, 3])).toBe(4);
  });
});