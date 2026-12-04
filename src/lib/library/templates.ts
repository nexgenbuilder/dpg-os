import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type TemplateKey =
  | "estimate"
  | "proposal_contract"
  | "design_agreement"
  | "work_order"
  | "change_order"
  | "material_list"
  | "invoice"
  | "payroll_report"
  | "expense_report";

export type TemplateCategory = "sales" | "operations" | "financials" | "payroll";

export interface TemplateBlueprint {
  key: TemplateKey;
  title: string;
  subtitle: string;
  category: TemplateCategory;
  fields: [string, string][];
  columns: { label: string; width: number }[];
  rowCount: number;
  notesHeading: string;
  notesPrompt: string;
  signatures: string[];
}

export const TEMPLATE_CATEGORY_LABELS: Record<TemplateCategory, string> = {
  sales: "Sales & Contracts",
  operations: "Operations & Field",
  financials: "Financials",
  payroll: "Payroll",
};

export const TEMPLATE_BLUEPRINTS: Record<TemplateKey, TemplateBlueprint> = {
  estimate: {
    key: "estimate",
    title: "PROJECT ESTIMATE",
    subtitle: "DPG Outdoor Living — Scope & Pricing Worksheet",
    category: "sales",
    fields: [
      ["Client Name", "Estimate # / Version"],
      ["Property Address", "Prepared By"],
      ["Phone / Email", "Date / Valid Until"],
    ],
    columns: [
      { label: "Scope / Item", width: 220 },
      { label: "Class (Base/Opt)", width: 90 },
      { label: "Qty", width: 55 },
      { label: "Unit", width: 55 },
      { label: "Total ($)", width: 92 },
    ],
    rowCount: 10,
    notesHeading: "Allowances, Assumptions & Exclusions",
    notesPrompt: "List allowances, site assumptions, permits, or excluded work.",
    signatures: ["Estimator", "Client Review"],
  },
  proposal_contract: {
    key: "proposal_contract",
    title: "PROPOSAL & CONSTRUCTION CONTRACT",
    subtitle: "DPG Outdoor Living — Design & Build Agreement",
    category: "sales",
    fields: [
      ["Client Name", "Contract #"],
      ["Project Site Address", "Project Manager / Rep"],
      ["Target Start Date", "Contract Total ($)"],
    ],
    columns: [
      { label: "Approved Scope of Work", width: 320 },
      { label: "Milestone", width: 100 },
      { label: "Amount ($)", width: 92 },
    ],
    rowCount: 8,
    notesHeading: "Terms, Payment Schedule & Warranty",
    notesPrompt: "Deposit, progress draws, change-order policy, and workmanship warranty.",
    signatures: ["Client Signature & Date", "DPG Outdoor Living Representative & Date"],
  },
  design_agreement: {
    key: "design_agreement",
    title: "DESIGN SERVICES AGREEMENT",
    subtitle: "DPG Outdoor Living — Concept, 3D & Site Planning",
    category: "sales",
    fields: [
      ["Client Name", "Agreement #"],
      ["Property Address", "Senior Designer"],
      ["Design Fee ($)", "Date"],
    ],
    columns: [
      { label: "Design Deliverable", width: 290 },
      { label: "Revisions Included", width: 120 },
      { label: "Target Date", width: 102 },
    ],
    rowCount: 7,
    notesHeading: "Design Scope, Ownership & Next Steps",
    notesPrompt: "Site survey, concept review, 3D walkthrough, and credit toward construction.",
    signatures: ["Client Signature & Date", "DPG Designer & Date"],
  },
  work_order: {
    key: "work_order",
    title: "FIELD WORK ORDER",
    subtitle: "DPG Outdoor Living — Crew & Supervisor Dispatch",
    category: "operations",
    fields: [
      ["Project Name", "Work Order #"],
      ["Job Site Address", "Supervisor / Foreman"],
      ["Scheduled Start / End", "Sales Rep"],
    ],
    columns: [
      { label: "Task / Scope Instruction", width: 280 },
      { label: "Assigned To", width: 120 },
      { label: "Status / Check", width: 112 },
    ],
    rowCount: 9,
    notesHeading: "Site Access, Utilities & Safety Notes",
    notesPrompt: "Gate codes, staging area, utility markings, HOA hours, and special instructions.",
    signatures: ["Project Supervisor", "Construction Manager"],
  },
  change_order: {
    key: "change_order",
    title: "CHANGE ORDER",
    subtitle: "DPG Outdoor Living — Scope & Contract Adjustment",
    category: "operations",
    fields: [
      ["Project Name", "Change Order #"],
      ["Client Name", "Date"],
      ["Original Contract ($)", "Schedule Impact (Days)"],
    ],
    columns: [
      { label: "Description of Added / Modified Work", width: 320 },
      { label: "Reason", width: 100 },
      { label: "Price Impact ($)", width: 92 },
    ],
    rowCount: 7,
    notesHeading: "Authorization",
    notesPrompt: "Work described above is authorized upon written signature below.",
    signatures: ["Client Approval & Date", "DPG Representative & Date"],
  },
  material_list: {
    key: "material_list",
    title: "MATERIAL LIST & WALKTHROUGH SHEET",
    subtitle: "DPG Outdoor Living — Verification, Client Sign-Off & Vendor Order",
    category: "operations",
    fields: [
      ["Project Name", "Material List #"],
      ["Job Site Address", "Sales Rep / Supervisor"],
      ["Walkthrough Date", "Vendor Coordinator"],
    ],
    columns: [
      { label: "Material / Color / Spec", width: 215 },
      { label: "Qty", width: 55 },
      { label: "Unit", width: 55 },
      { label: "Vendor", width: 105 },
      { label: "Verified", width: 82 },
    ],
    rowCount: 10,
    notesHeading: "Walkthrough Adjustments & Delivery Notes",
    notesPrompt: "Note color confirmations, substitutions, drop-off location, and lead times.",
    signatures: ["Client Walkthrough Approval & Date", "Supervisor / Sales Rep & Date"],
  },
  invoice: {
    key: "invoice",
    title: "CLIENT INVOICE",
    subtitle: "DPG Outdoor Living — Billing & Payment Instructions",
    category: "financials",
    fields: [
      ["Bill To", "Invoice #"],
      ["Project Name & Address", "Invoice Date"],
      ["Payment Terms", "Due Date"],
    ],
    columns: [
      { label: "Description / Milestone", width: 310 },
      { label: "Qty / %", width: 90 },
      { label: "Amount ($)", width: 112 },
    ],
    rowCount: 8,
    notesHeading: "Payment Instructions",
    notesPrompt: "Include check payee, ACH / wire details, or online payment link.",
    signatures: ["Prepared By (Accounting)"],
  },
  payroll_report: {
    key: "payroll_report",
    title: "CREW PAYROLL & TIMESHEET REPORT",
    subtitle: "DPG Outdoor Living — Weekly In-House Crew Hours Ledger",
    category: "payroll",
    fields: [
      ["Pay Period Start", "Pay Period End"],
      ["Prepared By", "Supervisor Review"],
      ["Total Regular Hours", "Total Overtime Hours"],
    ],
    columns: [
      { label: "Crew Member", width: 150 },
      { label: "Project", width: 150 },
      { label: "Reg Hrs", width: 65 },
      { label: "OT Hrs", width: 65 },
      { label: "Total Hrs", width: 82 },
    ],
    rowCount: 11,
    notesHeading: "Exceptions, Corrections & Notes",
    notesPrompt: "Record late entries, PTO, or supervisor adjustments.",
    signatures: ["Supervisor Approval & Date", "Owner / Office Approval & Date"],
  },
  expense_report: {
    key: "expense_report",
    title: "COMPANY EXPENSE & RECEIPT REPORT",
    subtitle: "DPG Outdoor Living — One-Time & Recurring Expense Traceability",
    category: "financials",
    fields: [
      ["Reporting Period", "Prepared By"],
      ["Department / Project", "Approval Status"],
      ["Total One-Time ($)", "Total Recurring ($)"],
    ],
    columns: [
      { label: "Date", width: 68 },
      { label: "Vendor & Purpose", width: 184 },
      { label: "Requested By", width: 95 },
      { label: "Type", width: 75 },
      { label: "Amount ($)", width: 90 },
    ],
    rowCount: 10,
    notesHeading: "Receipt Verification & Approval Notes",
    notesPrompt: "Confirm receipts are attached and note any recurring billing changes.",
    signatures: ["Requester / Office", "Approved By Dave Garcia & Date"],
  },
};

const DPG_CHARCOAL = rgb(0.11, 0.12, 0.13);
const DPG_ORANGE = rgb(0.88, 0.39, 0.12);
const DPG_MUTED = rgb(0.42, 0.44, 0.47);
const DPG_BORDER = rgb(0.84, 0.85, 0.87);
const DPG_LIGHT = rgb(0.96, 0.96, 0.97);
const WHITE = rgb(1, 1, 1);

function drawTruncated(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  color = DPG_CHARCOAL,
) {
  page.drawText(text, { x, y, size, font, color });
}

export async function buildBlankTemplatePdf(
  key: TemplateKey,
  versionNumber = 1,
): Promise<Uint8Array> {
  const bp = TEMPLATE_BLUEPRINTS[key];
  const doc = await PDFDocument.create();
  doc.setTitle(`DPG Outdoor Living — ${bp.title} (v${versionNumber})`);
  doc.setAuthor("DPG Outdoor Living");
  doc.setSubject(bp.subtitle);

  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const margin = 50;
  const contentWidth = 612 - margin * 2;

  // Top header band
  page.drawRectangle({ x: 0, y: 720, width: 612, height: 72, color: DPG_CHARCOAL });
  page.drawRectangle({ x: 0, y: 716, width: 612, height: 4, color: DPG_ORANGE });
  drawTruncated(page, "DPG OUTDOOR LIVING", margin, 762, bold, 10, DPG_ORANGE);
  drawTruncated(page, bp.title, margin, 738, bold, 17, WHITE);
  drawTruncated(page, `Template v${versionNumber}`, 505, 762, font, 9, rgb(0.8, 0.82, 0.85));
  drawTruncated(page, bp.subtitle, margin, 700, font, 9, DPG_MUTED);

  // Metadata 2-column grid
  let y = 682;
  const colW = (contentWidth - 16) / 2;
  for (const [leftLabel, rightLabel] of bp.fields) {
    page.drawRectangle({
      x: margin,
      y: y - 24,
      width: colW,
      height: 24,
      borderColor: DPG_BORDER,
      borderWidth: 0.75,
    });
    page.drawRectangle({
      x: margin + colW + 16,
      y: y - 24,
      width: colW,
      height: 24,
      borderColor: DPG_BORDER,
      borderWidth: 0.75,
    });
    drawTruncated(page, leftLabel.toUpperCase(), margin + 6, y - 9, bold, 7, DPG_MUTED);
    drawTruncated(page, rightLabel.toUpperCase(), margin + colW + 22, y - 9, bold, 7, DPG_MUTED);
    y -= 30;
  }

  // Table header
  y -= 8;
  page.drawRectangle({ x: margin, y: y - 20, width: contentWidth, height: 20, color: DPG_LIGHT, borderColor: DPG_BORDER, borderWidth: 0.75 });
  let cx = margin;
  for (const col of bp.columns) {
    drawTruncated(page, col.label.toUpperCase(), cx + 5, y - 13, bold, 7.5, DPG_CHARCOAL);
    cx += col.width;
  }
  y -= 20;

  // Blank fillable rows
  const rowH = 22;
  for (let r = 0; r < bp.rowCount; r += 1) {
    page.drawRectangle({
      x: margin,
      y: y - rowH,
      width: contentWidth,
      height: rowH,
      borderColor: DPG_BORDER,
      borderWidth: 0.6,
    });
    let vx = margin;
    for (let c = 0; c < bp.columns.length - 1; c += 1) {
      const col = bp.columns[c];
      if (!col) continue;
      vx += col.width;
      page.drawLine({
        start: { x: vx, y },
        end: { x: vx, y: y - rowH },
        color: DPG_BORDER,
        thickness: 0.5,
      });
    }
    y -= rowH;
  }

  // Notes box
  y -= 14;
  drawTruncated(page, bp.notesHeading.toUpperCase(), margin, y, bold, 8, DPG_CHARCOAL);
  y -= 6;
  const notesH = 68;
  page.drawRectangle({
    x: margin,
    y: y - notesH,
    width: contentWidth,
    height: notesH,
    borderColor: DPG_BORDER,
    borderWidth: 0.75,
  });
  drawTruncated(page, bp.notesPrompt, margin + 6, y - 13, font, 8, DPG_MUTED);
  y -= notesH + 24;

  // Signature lines
  const sigCount = bp.signatures.length;
  const sigW = sigCount === 1 ? contentWidth / 2 : (contentWidth - 28) / 2;
  const sigY = Math.max(y - 16, 72);
  bp.signatures.forEach((label, idx) => {
    const sx = margin + idx * (sigW + 28);
    page.drawLine({
      start: { x: sx, y: sigY },
      end: { x: sx + sigW, y: sigY },
      color: DPG_CHARCOAL,
      thickness: 0.8,
    });
    drawTruncated(page, label, sx, sigY - 12, font, 8, DPG_MUTED);
  });

  // Footer
  drawTruncated(
    page,
    `DPG Outdoor Living • Blank Starter Template (${bp.key} v${versionNumber}) • Dream. Design. Build.`,
    margin,
    28,
    font,
    7.5,
    DPG_MUTED,
  );

  return doc.save();
}

export function nextTemplateVersion(existingVersions: number[]): number {
  if (existingVersions.length === 0) return 1;
  return Math.max(...existingVersions) + 1;
}