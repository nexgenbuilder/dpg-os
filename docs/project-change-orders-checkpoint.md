# Project change-order budgets

September 21, 2026. Draft source update extending PR #3. No production migration, customer-record edit, deployment or merge was performed. The existing charcoal/orange controls, responsive tables and explicit action buttons are retained.

## Workflow

Project cards now provide **Change orders**, and each project has a **Change orders** tab. Financials provides **Manage change orders**; margins and reports link directly to the change review.

1. **New change order** captures a scope description, signed contract change, signed cost-budget change and internal cost basis. Positive amounts add to the plan; negative amounts represent credits or reductions. Enter zero explicitly for no change. Saving creates a draft with no budget effect.
2. **Edit draft** updates an unsent draft. **Mark as sent** records that the customer received it outside the CRM. Sent requests can **Return to draft**, **Mark declined**, or **Discard request**. Earlier versions and discarded requests stay in history.
3. **Review approval** displays the current contract/cost budget alongside the totals after approval. The user records the date the customer approved and a reference identifying who approved, the method and supporting document/message. Acknowledgment is required before **Record approval and update budget**. This records an approval received outside the CRM; it does not collect a signature or send a document.
4. An approved change is locked. **Create adjustment** starts a separate, linked draft for a correction or credit. Approval never rewrites the original accepted estimate or project baseline.
5. **View change** exposes details, available actions and **View change history**. History retains each saved draft, status transition, approval reference, cost record and earlier imported record. Project Activity and the audit log record changes too.

These are summary budget adjustments. They do not automatically create material quantities, labor actuals, invoices or expenses. Record project requirements in Materials and actual spending in Expenses. Detailed change-order scope/cost lines and branded change documents remain future work.

## Existing records and calculation rules

- Existing change-order prices, statuses, descriptions and approval timestamps are preserved. Their original rows are captured in immutable history before the migration adds fields.
- Earlier records have `cost_impact = NULL`, not zero. Approved contract changes still count, while profit and margin show **Cost review needed** until each approved change's cost is recorded.
- **Record missing cost** captures an earlier approved change's internal cost impact and its basis once. The signed contract amount and earlier approval remain unchanged. Later corrections require a separate adjustment. Closed projects must be reopened for this operation.
- Current contract = original contract + approved signed contract changes. Current cost budget = original cost budget + approved signed cost changes. Draft, sent, declined and discarded requests do not contribute.
- Forecast cost uses the higher of each project's current cost budget and its recorded project expenses. Portfolio profit sums those project results and subtracts company/unassigned expenses. A project under budget cannot conceal another project's recorded overrun.
- Project detail, project cards, owner Home contract totals, Financials, Reports and CSV exports use the same calculation engine. Project profitability uses lifetime expenses; the expense breakdown and recorded-expenses report metric use the selected date range, labeled in the interface and export.
- Existing-project estimate connection reviews include already approved changes in their current totals and review token. A new approval invalidates an open connection review. Replacing a legacy baseline cannot drive the current contract or known cost budget below zero.

## Database and access

Apply additive `drizzle/migrations/0007_project_change_orders.sql` after 0006, through the existing journal-based workflow, before serving this source. A fresh environment needs 0005 → 0006 → 0007 after the earlier estimating migrations. Do not use schema push against the intentionally empty schema. No earlier migration is modified.

The migration adds cost/review/revision fields to `change_orders`, creates immutable `change_order_events`, and exposes checked draft, approval-preview, status-transition and earlier-cost RPCs. New records default to DRAFT. Direct authenticated INSERT/UPDATE/DELETE grants are removed; all mutations go through revision-aware RPCs. Approved records and history have database guards, and changes/events commit atomically.

Management requires finance write permission or both project and estimating write permission: owner/admin, project manager, estimator, sales and accounting under the current role map. A field-only account continues to update material progress but cannot record contract approvals. The UI reads the same server permission helper. Read visibility follows the existing CRM's authenticated read policies.

Approvals lock the change order then its project, compare a server-generated review token, require a customer approval reference/date, and prevent a negative resulting current contract or known cost budget. Sent/draft edits use expected revisions. Closed projects reject writes. Exact create/approval/cost retries do not duplicate records or events. Adjustment sources must be approved changes from the same project. A failed audit write rolls back the mutation.

## Verification and release checks

- 140 tests pass across ten suites, including 72 PostgreSQL workflow tests against the real migrations and five new shared-budget calculation tests.
- Coverage includes draft/no-budget behavior, evidence/date requirements, legacy preservation/unknown costs, one-time earlier cost recording, role restrictions, direct-write denial, locked approvals, signed credits, cross-project targets, stale edits/reviews, discarded requests, completion, atomic audit rollback, and accepted-budget/reconciliation interactions.
- TypeScript, production build and focused lint pass. The project-list route retains two existing Fast Refresh export warnings.
- No authenticated visual walkthrough or multi-client database contention test is claimed. The prior local browser preview was rejected by browser policy; no alternative browser path was used.

Before release, apply the migrations in the normal test environment and review an existing approved change with missing cost, a new positive change, a negative adjustment, a declined/discarded request, and a completed/reopened project. Compare totals across Project → Financials, Financials → Margins, Home, Reports and exported CSVs. In a second session change the project budget during an approval or estimate-connection review and confirm that refreshing is required. Verify labeled actions, keyboard operation and desktop/mobile layouts using owner/PM/estimator/sales/accounting/field accounts.

## Next work

Labor and subcontractor actuals, detailed change-order cost/material lines, and document/contract workflows remain open. The earlier Sprint 15/16 and authenticated UI acceptance gates remain open as well.
