import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { renderProposalPdf, pdfSafe } from "./pdf-template";
import type { Proposal } from "@/lib/estimating/proposal";

const scope = (i: number) => ({ id: `s${i}`, name: `Scope ${i} — pavers`, description: "Long “quoted” description ".repeat(40), quantity: 800, unitCode: "SF", price: 1000 * i });
const p: Proposal = {
  estimateCode: "DPG-E-0001", estimateName: "Los Altos Hills Backyard", versionNumber: 2, status: "APPROVED",
  preparedFor: "Smith Family", propertyAddress: "1 Hill Rd, Los Altos Hills, CA", date: "October 11, 2026",
  baseScopes: Array.from({ length: 12 }, (_, i) => scope(i + 1)), baseContractPrice: 78000,
  options: [scope(20)], alternates: [scope(21)], exclusions: ["Permits"], allowances: [{ scopeName: "Kitchen", description: "Appliances", amount: 12000 }],
  selectedOptionIds: [], totalPresentedPrice: 78000,
  branding: { companyName: "DPG Outdoor Living", license: "", phone: "", email: "", website: "", address: "", terms: "", paymentTerms: "", validityDays: 30 },
};

describe("proposal pdf", () => {
  it("renders a valid multi-page pdf", async () => {
    const { bytes, pageCount } = await renderProposalPdf(p);
    expect(pageCount).toBeGreaterThan(3);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(pageCount);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
  it("embeds supplied project photos and skips unreadable ones", async () => {
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    const plain = await renderProposalPdf(p);
    const withPhotos = await renderProposalPdf(p, {
      photos: [{ bytes: png, type: "png", caption: "Patio" }, { bytes: new Uint8Array([1, 2]), type: "jpg" }],
    });
    expect(withPhotos.bytes.byteLength).toBeGreaterThan(plain.bytes.byteLength);
  });
  it("normalises unsupported characters", () => {
    expect(pdfSafe("“a” — b…")).toBe('"a" - b...');
  });
});
