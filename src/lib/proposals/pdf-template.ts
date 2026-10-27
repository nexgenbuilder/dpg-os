import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

import type { Proposal, ProposalScope } from "@/lib/estimating/proposal";

export type ProposalTemplate = "luxury";
export const PROPOSAL_TEMPLATES: { id: ProposalTemplate; label: string }[] = [
  { id: "luxury", label: "Luxury — editorial" },
];

const W = 612;
const H = 792;
const M = 56;
const INK = rgb(0.09, 0.09, 0.1);
const MUTED = rgb(0.42, 0.42, 0.45);
const RULE = rgb(0.86, 0.86, 0.86);
const ORANGE = rgb(0.91, 0.42, 0.13);
const CHARCOAL = rgb(0.07, 0.07, 0.08);
const WHITE = rgb(1, 1, 1);

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);

/** Standard PDF fonts only encode WinAnsi; normalise everything else so rendering never throws. */
export function pdfSafe(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00a0/g, " ")
    .replace(/[\r\t]/g, " ")
    .replace(/[^\n\x20-\x7E\u00A1-\u00FF]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of pdfSafe(text).split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) line = next;
      else {
        if (line) out.push(line);
        line = word;
        while (font.widthOfTextAtSize(line, size) > width && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut--;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
    }
    out.push(line);
  }
  return out;
}

type Fonts = { serif: PDFFont; serifBold: PDFFont; sans: PDFFont; sansBold: PDFFont };

class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    private f: Fonts,
    private header: string,
  ) {}
  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: ORANGE });
    this.page.drawText(pdfSafe(this.header), { x: M, y: H - 34, size: 8, font: this.f.sansBold, color: MUTED });
    this.y = H - 72;
  }
  ensure(h: number) {
    if (this.y - h < M + 24) this.newPage();
  }
  heading(text: string) {
    this.ensure(70);
    this.y -= 8;
    this.page.drawRectangle({ x: M, y: this.y - 2, width: 3, height: 20, color: ORANGE });
    this.page.drawText(pdfSafe(text).toUpperCase(), { x: M + 12, y: this.y + 2, size: 15, font: this.f.sansBold, color: INK });
    this.y -= 28;
  }
  para(text: string, opts: { size?: number; color?: ReturnType<typeof rgb>; font?: PDFFont; indent?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.font ?? this.f.serif;
    const x = M + (opts.indent ?? 0);
    for (const line of wrap(text, font, size, W - M - x)) {
      this.ensure(size + 4);
      this.page.drawText(line, { x, y: this.y, size, font, color: opts.color ?? INK });
      this.y -= size + 4;
    }
  }
  row(label: string, value: string, opts: { bold?: boolean; size?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.bold ? this.f.sansBold : this.f.sans;
    const vw = font.widthOfTextAtSize(pdfSafe(value), size);
    const lines = wrap(label, font, size, W - 2 * M - vw - 24);
    this.ensure(lines.length * (size + 4) + 8);
    lines.forEach((line, i) => {
      this.page.drawText(line, { x: M, y: this.y, size, font, color: INK });
      if (i === 0) this.page.drawText(pdfSafe(value), { x: W - M - vw, y: this.y, size, font, color: INK });
      this.y -= size + 4;
    });
    this.page.drawLine({ start: { x: M, y: this.y + 2 }, end: { x: W - M, y: this.y + 2 }, thickness: 0.5, color: RULE });
    this.y -= 12;
  }
  gap(n = 10) {
    this.y -= n;
  }
}

function scopeBlock(w: Writer, f: Fonts, scope: ProposalScope, showPrice = true) {
  const descLines = wrap(scope.description, f.serif, 10, W - 2 * M - 12).length;
  // Keep the title with at least three lines of its description on the same page.
  w.ensure(22 + Math.min(descLines, 3) * 14);
  w.row(scope.name, showPrice ? money(scope.price) : "", { bold: true, size: 11 });
  if (scope.quantity > 0 && scope.unitCode)
    w.para(`${scope.quantity.toLocaleString("en-US")} ${scope.unitCode}`, { size: 8, color: MUTED, font: f.sans, indent: 12 });
  if (scope.description) w.para(scope.description, { indent: 12 });
  w.gap(8);
}

export type RenderOptions = {
  template?: ProposalTemplate;
  logo?: { bytes: Uint8Array; type: "png" | "jpg" };
  documentId?: string;
  /** Customer-safe project photos (already filtered by the caller). */
  photos?: { bytes: Uint8Array; type: "png" | "jpg"; caption?: string }[];
};

/** Render the customer-safe Proposal model to PDF bytes. Reads nothing except the Proposal. */
export async function renderProposalPdf(p: Proposal, opts: RenderOptions = {}) {
  const doc = await PDFDocument.create();
  const title = p.estimateName || "Outdoor Living Proposal";
  doc.setTitle(pdfSafe(`${title} - Proposal v${p.versionNumber}`));
  doc.setAuthor(pdfSafe(p.branding.companyName));
  doc.setCreator("DPG OS");
  const f: Fonts = {
    serif: await doc.embedFont(StandardFonts.TimesRoman),
    serifBold: await doc.embedFont(StandardFonts.TimesRomanBold),
    sans: await doc.embedFont(StandardFonts.Helvetica),
    sansBold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  let logo: PDFImage | undefined;
  if (opts.logo) {
    try {
      logo = opts.logo.type === "png" ? await doc.embedPng(opts.logo.bytes) : await doc.embedJpg(opts.logo.bytes);
    } catch {
      logo = undefined;
    }
  }

  // Cover
  const cover = doc.addPage([W, H]);
  cover.drawRectangle({ x: 0, y: 0, width: W, height: H, color: CHARCOAL });
  cover.drawRectangle({ x: M, y: H - 300, width: 4, height: 150, color: ORANGE });
  if (logo) {
    const s = Math.min(180 / logo.width, 70 / logo.height);
    cover.drawImage(logo, { x: M, y: H - 120, width: logo.width * s, height: logo.height * s });
  } else {
    cover.drawText(pdfSafe(p.branding.companyName).toUpperCase(), { x: M, y: H - 100, size: 18, font: f.sansBold, color: WHITE });
  }
  cover.drawText("PROPOSAL", { x: M + 18, y: H - 170, size: 11, font: f.sansBold, color: ORANGE });
  let cy = H - 200;
  for (const line of wrap(title, f.serifBold, 30, W - 2 * M - 18).slice(0, 3)) {
    cover.drawText(line, { x: M + 18, y: cy, size: 30, font: f.serifBold, color: WHITE });
    cy -= 34;
  }
  const meta = [
    ["Prepared for", p.preparedFor],
    ["Property", p.propertyAddress || "Address to be confirmed"],
    ["Date", p.date],
    ["Proposal", `${p.estimateCode || "-"} - Version ${p.versionNumber}`],
    ["Valid for", `${p.branding.validityDays} days`],
  ];
  let my = 230;
  for (const [k, v] of meta) {
    cover.drawText(pdfSafe(k).toUpperCase(), { x: M, y: my, size: 7, font: f.sansBold, color: ORANGE });
    cover.drawText(wrap(v ?? "", f.sans, 11, W - 2 * M)[0] ?? "", { x: M, y: my - 14, size: 11, font: f.sans, color: WHITE });
    my -= 34;
  }
  cover.drawText("DREAM. DESIGN. BUILD.", { x: M, y: 40, size: 8, font: f.sansBold, color: MUTED });

  const w = new Writer(doc, f, `${p.branding.companyName}  |  ${p.estimateCode} v${p.versionNumber}`);
  w.newPage();

  w.heading("Project vision");
  w.para(
    `Thank you for the opportunity to present this proposal for ${p.preparedFor}${p.propertyAddress ? ` at ${p.propertyAddress}` : ""}. The following pages describe the scope of work, investment and terms for your project.`,
  );
  w.gap(14);

  const embedded: { img: PDFImage; caption?: string }[] = [];
  for (const ph of (opts.photos ?? []).slice(0, 6)) {
    try {
      const img = ph.type === "png" ? await doc.embedPng(ph.bytes) : await doc.embedJpg(ph.bytes);
      embedded.push({ img, ...(ph.caption ? { caption: ph.caption } : {}) });
    } catch {
      /* skip unreadable photo */
    }
  }
  if (embedded.length) {
    w.heading("Project imagery");
    const gap = 14;
    const cw = (W - 2 * M - gap) / 2;
    const ch = cw * 0.66;
    for (let i = 0; i < embedded.length; i += 2) {
      w.ensure(ch + 30);
      const top = w.y;
      for (let j = 0; j < 2 && i + j < embedded.length; j++) {
        const { img, caption } = embedded[i + j]!;
        const x = M + j * (cw + gap);
        const s = Math.max(cw / img.width, ch / img.height);
        const dw = img.width * s, dh = img.height * s;
        // Fit by contain to stay within the cell (pdf-lib has no clipping helper here).
        const c = Math.min(cw / img.width, ch / img.height);
        void dw; void dh;
        const iw = img.width * c, ih = img.height * c;
        w.page.drawImage(img, { x: x + (cw - iw) / 2, y: top - ch + (ch - ih) / 2, width: iw, height: ih });
        if (caption)
          w.page.drawText(wrap(caption, f.sans, 8, cw)[0] ?? "", { x, y: top - ch - 12, size: 8, font: f.sans, color: MUTED });
      }
      w.y = top - ch - 28;
    }
    w.gap(8);
  }

  w.heading("Scope of work");
  if (!p.baseScopes.length) w.para("No base scopes are included in this version.", { color: MUTED });
  for (const s of p.baseScopes) scopeBlock(w, f, s);
  w.ensure(40);
  w.row("Base contract price", money(p.baseContractPrice), { bold: true, size: 13 });
  if (p.totalPresentedPrice !== p.baseContractPrice)
    w.row("Total with selected options", money(p.totalPresentedPrice), { bold: true, size: 13 });
  w.gap(14);

  if (p.options.length) {
    w.heading("Optional upgrades");
    for (const s of p.options) {
      const sel = p.selectedOptionIds.includes(s.id);
      scopeBlock(w, f, { ...s, name: `${s.name}${sel ? " (included)" : ""}` });
    }
    w.gap(8);
  }
  if (p.alternates.length) {
    w.heading("Alternates");
    for (const s of p.alternates) scopeBlock(w, f, s);
    w.gap(8);
  }
  if (p.allowances.length) {
    w.heading("Allowances");
    w.para("Allowances are budgeted amounts for selections not yet finalized. Final cost is adjusted to actual selections.", { size: 9, color: MUTED });
    w.gap(4);
    for (const a of p.allowances) w.row(`${a.scopeName} - ${a.description}`, money(a.amount));
    w.gap(8);
  }
  if (p.exclusions.length) {
    w.heading("Exclusions");
    for (const e of p.exclusions) w.para(`-  ${e}`);
    w.gap(8);
  }

  w.heading("Payment schedule");
  w.para(p.branding.paymentTerms || "Payment schedule to be confirmed.");
  w.gap(8);
  w.heading("Schedule assumptions");
  w.para("Schedule is confirmed after acceptance, permitting and material lead times. Weather and site conditions may affect timing.");
  w.gap(8);
  w.heading("Terms and conditions");
  w.para(p.branding.terms || "Terms and conditions to be confirmed.", { size: 9 });
  w.gap(8);
  w.para(`This proposal is valid for ${p.branding.validityDays} days from ${p.date}.`, { size: 9, color: MUTED });
  w.gap(10);

  w.ensure(190);
  w.heading("Acceptance");
  w.para("By signing below, the client accepts this proposal, its scope, pricing and terms.");
  w.gap(30);
  for (const label of ["Client signature", "Printed name", "Date"]) {
    w.page.drawLine({ start: { x: M, y: w.y }, end: { x: M + 280, y: w.y }, thickness: 0.7, color: INK });
    w.page.drawText(label, { x: M, y: w.y - 12, size: 8, font: f.sans, color: MUTED });
    w.y -= 40;
  }

  // Footers
  const pages = doc.getPages();
  const contact = [p.branding.companyName, p.branding.license && `Lic. ${p.branding.license}`, p.branding.phone, p.branding.email, p.branding.website]
    .filter((v) => v && !/placeholder|set in admin/i.test(String(v)))
    .join("   ");
  pages.forEach((pg, i) => {
    if (i === 0) return;
    pg.drawText(pdfSafe(contact).slice(0, 120), { x: M, y: 28, size: 7, font: f.sans, color: MUTED });
    const label = `${i + 1} / ${pages.length}`;
    pg.drawText(label, { x: W - M - f.sans.widthOfTextAtSize(label, 7), y: 28, size: 7, font: f.sans, color: MUTED });
  });

  const bytes = await doc.save();
  return { bytes, pageCount: pages.length };
}
