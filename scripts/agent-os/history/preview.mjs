// Offline only. Inputs are untrusted, manually transcribed evidence. Never post to a ledger.
import { createHash } from "node:crypto";

const kinds = new Set([
  "supplier_invoice", "receipt", "subcontractor_bill", "customer_invoice", "credit",
  "payment", "timesheet", "payroll", "estimate", "change_order", "project",
]);
const purchases = new Set(["supplier_invoice", "receipt", "subcontractor_bill"]);
const financial = new Set([...purchases, "customer_invoice", "credit", "payment", "estimate", "change_order", "payroll"]);
const label = value => typeof value === "string" && value.trim().length > 0 && value.length <= 200;
const normalized = value => value.trim().normalize("NFKC").toLowerCase();
const hash = data => createHash("sha256").update(data).digest("hex");

function cents(value) {
  if (typeof value !== "string" || !/^-?\d{1,12}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.replace(/^-/, "").split(".");
  const magnitude = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return value.startsWith("-") ? -magnitude : magnitude;
}

function dateOK(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value);
}

function inspect(doc, issues) {
  if (!kinds.has(doc.kind)) issues.add("classify");
  if (!dateOK(doc.date)) issues.add("check_date");
  if (!label(doc.projectRef)) issues.add("link_project");
  if (!label(doc.partyRef) || !label(doc.reference)) issues.add("identify_source");
  if (!financial.has(doc.kind)) return;
  if (doc.currency !== "USD") issues.add("check_currency");
  const total = cents(doc.total);
  if (total === null) issues.add("missing_or_invalid_total");
  else if (total <= 0n || doc.kind === "credit") issues.add("review_credit_or_zero");
  if (!Array.isArray(doc.lines) || !doc.lines.length || doc.lines.length > 5000) {
    issues.add("check_lines");
    return;
  }
  // Adjustments must be explicit. Missing tax/freight must not silently become zero.
  let sum = cents(doc.adjustment);
  if (sum === null) issues.add("check_adjustment");
  for (const line of doc.lines) {
    const amount = cents(line?.amount);
    if (amount === null) issues.add("check_line_amount");
    if (amount === null || sum === null) sum = null;
    else sum += amount;
    if (!label(line?.locator)) issues.add("locate_line");
    if (purchases.has(doc.kind)) {
      if (amount !== null && amount <= 0n) issues.add("review_return");
      if (!label(line?.unit) || typeof line?.quantity !== "string" ||
          !/^\d{1,9}(?:\.\d{1,6})?$/.test(line.quantity) || !/[1-9]/.test(line.quantity)) {
        issues.add("check_purchase_units");
      }
    }
  }
  if (sum !== null && total !== null && sum !== total) issues.add("total_mismatch");
}

// One original per entry. Never include the original, party names, payroll or paths in reports.
export function previewBatch(documents, readOriginal) {
  if (!Array.isArray(documents) || !documents.length || documents.length > 1000) {
    throw new Error("Expected 1–1000 documents");
  }
  const hashes = new Map(), references = new Map();
  const rows = documents.map((doc, index) => {
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) throw new Error("Invalid entry");
    const issues = new Set();
    inspect(doc, issues);
    const bytes = readOriginal(doc);
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw new Error("Empty or invalid original");
    const digest = hash(bytes);
    const row = { position: index + 1, sha256: digest, issues };
    if (hashes.has(digest)) {
      row.duplicateOf = hashes.get(digest);
      issues.add("duplicate_bytes");
    } else hashes.set(digest, row.position);
    if (label(doc.partyRef) && label(doc.reference)) {
      // Group across receipts and invoices. A shared identifier only warrants a review.
      const key = JSON.stringify([normalized(doc.partyRef), normalized(doc.reference)]);
      if (!references.has(key)) references.set(key, []);
      references.get(key).push(row);
    }
    return row;
  });
  for (const group of references.values()) {
    if (new Set(group.map(row => row.sha256)).size > 1) {
      for (const row of group) row.issues.add("possible_duplicate_or_revision");
    }
  }
  return {
    mode: "preview_only",
    documents: rows.length,
    uniqueOriginals: hashes.size,
    flagged: rows.filter(row => row.issues.size).length,
    rows: rows.map(row => ({ ...row, issues: [...row.issues], reviewRequired: true })),
  };
}
