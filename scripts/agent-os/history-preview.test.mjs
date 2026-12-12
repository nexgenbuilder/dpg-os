import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { previewBatch } from "./history/preview.mjs";

const line = { locator: "row 2", amount: "0.10", quantity: "1", unit: "EA" };
const doc = {
  file: "synthetic.csv", kind: "supplier_invoice", partyRef: "DEMO-PRIVATE",
  reference: "SYN-123", projectRef: "DEMO-1", date: "2024-02-29", currency: "USD",
  lines: [line], adjustment: "0.20", total: "0.30",
};
const preview = (...docs) => previewBatch(docs, d => Buffer.from(d.file));
const issues = overrides => preview({ ...doc, ...overrides }).rows[0].issues;

test("exact cents, stable digest, mandatory review and no sensitive fields", () => {
  const report = preview(doc);
  assert.deepEqual(report, preview(doc));
  assert.equal(report.flagged, 0);
  assert.equal(report.rows[0].reviewRequired, true);
  assert.doesNotMatch(JSON.stringify(report), /DEMO|SYN-123|synthetic|0\.30/);
  assert.deepEqual(issues({ total: "0.31" }), ["total_mismatch"]);
  assert.deepEqual(issues({ adjustment: undefined }), ["check_adjustment"]);
  for (const amount of [null, 1, "1e2", "0.005", ""]) {
    assert.ok(issues({ total: amount }).includes("missing_or_invalid_total"));
  }
});

test("byte repeats and cross-kind reference conflicts flag distinct risks", () => {
  const r = preview(doc, doc, { ...doc, file: "other.pdf", kind: "receipt", reference: " syn-123 " });
  assert.equal(r.uniqueOriginals, 2);
  assert.equal(r.rows[1].duplicateOf, 1);
  assert.ok(r.rows.every(row => row.issues.includes("possible_duplicate_or_revision")));
  assert.equal(preview(doc, { ...doc, file: "other.pdf", partyRef: "other" }).flagged, 0);
});

test("missing units only apply to purchases and credits remain under review", () => {
  const lines = [{ ...line, quantity: "0", unit: null }];
  assert.deepEqual(issues({ lines }), ["check_purchase_units"]);
  assert.deepEqual(issues({ lines, kind: "customer_invoice" }), []);
  assert.deepEqual(issues({ kind: "credit" }), ["review_credit_or_zero"]);
  assert.deepEqual(issues({ kind: "timesheet", date: "2023-02-29", projectRef: "" }), ["check_date", "link_project"]);
  assert.deepEqual(issues({ kind: "unknown" }), ["classify"]);
});

test("CLI hashes actual originals and refuses traversal and symlinks without leaking paths", () => {
  const dir = mkdtempSync(join(tmpdir(), "dpg-test-"));
  const run = entries => {
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(entries));
    return spawnSync(process.execPath, [fileURLToPath(new URL("./history/check.mjs", import.meta.url)), dir], { encoding: "utf8" });
  };
  try {
    for (const name of [doc.file, "copy.csv"]) writeFileSync(join(dir, name), "DEMO-PRIVATE");
    symlinkSync(doc.file, join(dir, "link.csv"));
    assert.equal(run([doc]).status, 0);
    const r = run([doc, { ...doc, file: "copy.csv" }]);
    assert.equal(r.status, 2);
    assert.equal(JSON.parse(r.stdout).uniqueOriginals, 1);
    for (const file of ["../private.csv", "link.csv", "absent.csv"]) {
      const failure = run([{ ...doc, file }]);
      assert.equal(failure.status, 1);
      assert.equal(failure.stdout, "");
      assert.ok(!failure.stderr.includes(file));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
