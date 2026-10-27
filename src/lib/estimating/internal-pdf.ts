import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

import { pdfSafe } from "@/lib/proposals/pdf-template";
import type { EstimateResult } from "./calc";

const W = 792; // landscape letter
const H = 612;
const M = 40;
const INK = rgb(0.09, 0.09, 0.1);
const MUTED = rgb(0.42, 0.42, 0.45);
const RULE = rgb(0.86, 0.86, 0.86);
const ORANGE = rgb(0.91, 0.42, 0.13);
const money = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);

export type InternalPdfInput = {
  estimateName: string;
  estimateCode: string;
  versionNumber: number;
  status: string;
  preparedBy: string;
  generatedAt: string;
  result: EstimateResult;
  basisByLine: Record<string, { basis: string | null; source: string | null }>;
  openQuestions: { question: string; blocksPricing: boolean }[];
};

/** Internal estimate (costs, margins, basis). Watermarked on every page; never sent to customers. */
export async function renderInternalEstimatePdf(d: InternalPdfInput) {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`INTERNAL - ${d.estimateName} v${d.versionNumber}`));
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([W, H]);
  let y = 0;
  const header = `DPG OUTDOOR LIVING  ·  INTERNAL ESTIMATE - NOT FOR CUSTOMER  ·  ${d.estimateCode} v${d.versionNumber}`;
  const startPage = () => {
    page.drawText("INTERNAL", { x: 190, y: 170, size: 120, font: bold, color: rgb(0.93, 0.93, 0.93), rotate: degrees(25) });
    page.drawRectangle({ x: 0, y: H - 5, width: W, height: 5, color: ORANGE });
    page.drawText(pdfSafe(header).replace("·", "-").replace("·", "-"), { x: M, y: H - 26, size: 8, font: bold, color: MUTED });
    y = H - 50;
  };
  startPage();
  const ensure = (h: number) => { if (y - h < M) { page = doc.addPage([W, H]); startPage(); } };
  const text = (t: string, x: number, size = 9, f = sans, color = INK) => page.drawText(pdfSafe(t).slice(0, 140), { x, y, size, font: f, color });
  const right = (t: string, xr: number, size = 9, f = sans) => { const s = pdfSafe(t); page.drawText(s, { x: xr - f.widthOfTextAtSize(s, size), y, size, font: f, color: INK }); };
  const rule = () => page.drawLine({ start: { x: M, y: y - 3 }, end: { x: W - M, y: y - 3 }, thickness: 0.5, color: RULE });

  text(d.estimateName, M, 18, bold); y -= 20;
  text(`Version ${d.versionNumber} · ${d.status} · prepared by ${d.preparedBy} · ${d.generatedAt}`.replace(/·/g, "-"), M, 9, sans, MUTED); y -= 24;

  const r = d.result;
  const summary: [string, number][] = [
    ["Materials", r.byCategory.MATERIAL], ["Labor", r.byCategory.LABOR], ["Equipment", r.byCategory.EQUIPMENT],
    ["Subcontract", r.byCategory.SUBCONTRACT], ["Allowances", r.byCategory.ALLOWANCE], ["Other", r.byCategory.OTHER],
    ["Scope factors", r.scopeFactorAmount], ["Direct cost", r.directCost], ["Project factors", r.projectFactorAmount],
    ["Projected cost", r.projectedCost], ["Selling price", r.sellingPrice], ["Projected profit", r.projectedProfit],
  ];
  text("FINANCIAL SUMMARY", M, 11, bold); y -= 16;
  summary.forEach(([k, v], i) => {
    const col = i % 3; const x = M + col * 240;
    page.drawText(pdfSafe(k), { x, y, size: 9, font: sans, color: MUTED });
    const s = money(v); page.drawText(s, { x: x + 200 - bold.widthOfTextAtSize(s, 9), y, size: 9, font: bold, color: INK });
    if (col === 2) y -= 14;
  });
  text(`Margin ${r.marginPercent.toFixed(2)}%   Markup ${r.markupPercent.toFixed(2)}%`, M, 9, bold); y -= 24;

  const cols = [M, M + 70, M + 330, M + 400, M + 470, M + 560, M + 650];
  for (const sr of r.scopes) {
    ensure(50);
    text(`${sr.scope.name}  (${sr.scope.commercialClass}, ${sr.scope.quantity} ${sr.scope.unitCode})`, M, 11, bold);
    right(money(sr.dpgCost), W - M, 11, bold); y -= 16;
    ["Type", "Description", "Qty", "Unit cost", "Total", "Basis", "Source"].forEach((h, i) => page.drawText(h, { x: cols[i]!, y, size: 7, font: bold, color: MUTED }));
    y -= 12;
    if (!sr.lines.length) { text("No cost lines.", cols[1]!, 8, sans, MUTED); y -= 12; }
    for (const lr of sr.lines) {
      ensure(14);
      const b = d.basisByLine[lr.line.id];
      text(lr.line.lineType, cols[0]!, 8);
      text(lr.line.description.slice(0, 48), cols[1]!, 8);
      text(`${lr.adjustedQuantity.toLocaleString("en-US")} ${lr.line.unitCode}`, cols[2]!, 8);
      text(money(lr.line.unitCost), cols[3]!, 8);
      text(money(lr.totalAmount) + (lr.line.responsibility !== "DPG" ? ` (${lr.line.responsibility})` : ""), cols[4]!, 8);
      text(b?.basis ?? "UNKNOWN", cols[5]!, 8, b?.basis ? sans : bold);
      text((b?.source ?? "").slice(0, 26), cols[6]!, 7, sans, MUTED);
      rule(); y -= 12;
    }
    y -= 10;
  }

  ensure(40);
  text("OPEN QUESTIONS", M, 11, bold); y -= 16;
  if (!d.openQuestions.length) { text("None.", M, 9, sans, MUTED); y -= 12; }
  for (const q of d.openQuestions) { ensure(14); text(`${q.blocksPricing ? "[BLOCKS PRICING] " : ""}${q.question}`, M, 9); y -= 13; }

  return doc.save();
}
