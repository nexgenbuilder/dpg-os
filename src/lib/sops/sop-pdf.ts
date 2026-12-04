import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { SopGuide } from "@/content/sops";

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if ((current + " " + word).trim().length > maxChars) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = (current + " " + word).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildSopPdfBytes(guide: SopGuide): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([612, 792]);
  let y = 740;
  const margin = 48;

  const ensureSpace = (needed: number) => {
    if (y - needed < 56) {
      page = pdf.addPage([612, 792]);
      y = 740;
    }
  };

  const drawLines = (lines: string[], size: number, isBold = false, color = rgb(0.15, 0.15, 0.17)) => {
    const f = isBold ? bold : font;
    for (const line of lines) {
      ensureSpace(size + 6);
      page.drawText(line, { x: margin, y, size, font: f, color });
      y -= size + 5;
    }
  };

  drawLines(["DPG OUTDOOR LIVING — PORTAL SOP"], 9, true, rgb(0.85, 0.35, 0.08));
  y -= 4;
  drawLines(wrapText(guide.title, 48), 20, true, rgb(0.1, 0.1, 0.12));
  drawLines([`Category: ${guide.category}   |   Who can use it: ${guide.audience}`], 9, false, rgb(0.4, 0.4, 0.45));
  y -= 10;

  drawLines(["Purpose"], 12, true);
  drawLines(wrapText(guide.purpose, 82), 10);
  y -= 10;

  drawLines(["Step-by-step instructions"], 12, true);
  guide.steps.forEach((step, idx) => {
    drawLines(wrapText(`${idx + 1}. ${step.title}`, 78), 10.5, true);
    drawLines(wrapText(step.detail, 82), 10);
    if (step.tip) drawLines(wrapText(`Tip: ${step.tip}`, 82), 9.5, false, rgb(0.35, 0.35, 0.4));
    y -= 4;
  });
  y -= 6;

  drawLines(["Rules & guardrails"], 12, true);
  for (const rule of guide.rules) {
    drawLines(wrapText(`• ${rule}`, 82), 10);
  }
  y -= 8;

  if (guide.faqs.length > 0) {
    drawLines(["Common questions"], 12, true);
    for (const faq of guide.faqs) {
      drawLines(wrapText(`Q: ${faq.q}`, 80), 10, true);
      drawLines(wrapText(`A: ${faq.a}`, 82), 10);
      y -= 4;
    }
  }

  return pdf.save();
}