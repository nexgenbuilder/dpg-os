# Historical evidence preflight

Run `node scripts/agent-os/history/check.mjs /private/batch` locally on Linux or macOS with Node 24. Keep the directory, manifests and output outside Git and shared build logs. This offline check reads one flat directory. It neither uploads originals nor calls OCR or a database. File extensions identify allowed inputs only. File content is hashed, never executed or parsed. Transcribe the metadata and amounts separately and check them against each original during review.

Use a UTF-8 manifest.json array of 1–1000 entries, maximum 4 MiB. Each entry references one regular PDF, PNG, JPEG, CSV or XLSX file up to 32 MiB by basename. Synthetic example

```json
[{
  "file":"sample.csv", "kind":"supplier_invoice", "partyRef":"DEMO-V",
  "reference":"DEMO-BILL-1", "date":"2026-01-01", "projectRef":"DEMO-P",
  "currency":"USD", "lines":[{"locator":"row 2","amount":"10.00","quantity":"2","unit":"EA"}],
  "adjustment":"0.00", "total":"10.00"
}]
```

Kinds include supplier_invoice, receipt, subcontractor_bill, customer_invoice, payment, credit, payroll, estimate, change_order, project and timesheet. Project and timesheet checks cover headers only. Use stable party and project references. The checker cannot verify those links against DPG. Supply monetary fields as decimal strings. Adjustment is the signed total of tax, shipping, discounts and other amounts excluded from the lines. Include explicit zero when verified. Use the original purchase quantity and unit. Never infer a missing quantity.

Exit 1 means an unreadable batch. Exit 2 means the report lists review flags. Exit 0 still requires human verification. Row positions are one-based. Repeated bytes point to their first occurrence within this batch. Different bytes sharing a normalized party and document number flag every match for review, including invoice and receipt pairs. Documents with different identifiers can still overlap. No cross-batch index exists yet. No row can update a rate, approve an expense or record a payment.

## Staging checkpoint

Commit 36d6dc120386f3a05fb3dd8395c06b8d7e3e0930 passed Actions runs 48912439579 and 48912446170. Push results included 42 standalone checks, 48 policy tests, 529 Vitest cases, typecheck, build and 27 native candidate groups. Migration 20261212012513 (dpg_owner_purchase_evidence_estimate_feedback_04) installed purchase-evidence-search.sql (blob b600eb6edbc4a7cfe25c3f6106f3608b520e5a0b) and estimate-bundle-feedback.sql (blob 72fe1f55b98ba44e6bf1aed8375f69a812f9b7a5). Both reject random credentials. The prior estimate function body matches estimate-bundle-workflow.sql at that commit.

The integration preview has 33 reviewed names. Deployment dpl_F3vuUJ1xWGvDvAg1nxJWvXDcziQ9 reached READY and the public branch bootstrap returned HTTP 401 AUTH_MISSING. External authenticated reads remain to be confirmed. Zero receipt records were available at release. Rollback order is to remove the additional name from the integration preview, redeploy and verify the restricted pack before any separately reviewed SQL reversal. Retain the journal and audit history.
