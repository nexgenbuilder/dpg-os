# Project materials and accepted-estimate handoff

September 21, 2026. Source update for review; no production migration, deployment, customer-record update, or merge was performed.

R asked to remove standalone stock inventory and track material allocation and value by project, from estimate through completion. PR #2 is merged. This work also incorporates the newer Lovable website checkpoint `5098fbd82c6def9a790fa81ca702c220e310692e`: Dave's portrait, reviews/awards, HGTV banner, and related media/CSS updates are preserved.

## What changes

| Area | Result |
| --- | --- |
| Navigation and old bookmarks | Inventory is removed. Old Inventory, item-detail and calculator URLs redirect to Projects. |
| Home and Reports | Global stock value, allocated stock value, reorder alerts and the Inventory report are removed. Reports → Projects shows material plans and values separately for each job, including completed jobs. |
| Materials | Remains the catalog for material classes, vendors, units and current rates. It is not a warehouse stock ledger. |
| Estimates | An accepted version exposes **Create project budget**. A checked transaction creates the project, original budget and included material requirements. Repeated requests return the existing project. |
| Existing jobs | Requirements and allocations are carried into a project material ledger. Duplicate requirements are grouped by item and unit; each allocation is carried once. Historical tables and raw source records are preserved. |
| Project navigation | Project cards include **Manage materials**. Project tabs support direct links, including `?view=materials`. |
| Project Materials | Search, active/needs-allocation/archive filters, planned/allocated/used quantities, captured-rate values, **Update progress**, **View details**, **Add project material**, and confirmed archive/restore for unused additions. |
| Original budget | Read-only accepted contract, cost budget, scope classifications/selections, cost lines, rates, factors and source version. Database guards also protect original project contract/cost fields. |
| Completion | **Update project status** records status/progress. Complete/Cancelled projects reject material writes. Reopening restores progress editing; the original budget remains locked. Updates appear in project Activity and the audit log. |

The existing charcoal/orange controls, responsive tables, labeled form fields and dialogs are reused. The opportunity's old nontransactional project-conversion button now directs users to accepted estimates, avoiding a second handoff that omitted budgets and materials.

## Quantity and value rules

- Planned material quantities from estimates include waste. BASE and selected OPTIONAL/ALTERNATE scopes become operational requirements. EXCLUDED and unselected scopes remain in the original snapshot.
- DPG, subcontractor, customer and other responsibilities all retain operational quantities. Only DPG-responsible material values enter DPG material summaries.
- Allocated is the total assigned to the project, including used quantity. Used cannot exceed allocated. Actual quantities may exceed the original plan; the original requirement stays unchanged.
- Material values use captured unit rates before estimate factors. The full original cost budget retains all estimating factors. Financial expenses remain the actual-cost ledger; allocation/use does not create or double-count expenses.
- Unknown historical rates stay unknown. Current warehouse or catalog prices are never substituted for missing historical prices. Value summaries identify unpriced lines; unlike units are never added into one quantity total.
- Legacy allocations whose unit differs from a requirement retain a separate row. No automatic unit conversion is inferred. Original raw requirements and allocations remain in `source_snapshot` and in their legacy tables.
- Additional materials do not amend the accepted budget. Their captured quantity/rate cannot be rewritten; an unused addition can be archived and replaced. Used additions and estimate-derived requirements remain in history.

## Database release order

Apply additive migration `drizzle/migrations/0005_project_materials_and_award.sql` through the existing journal-based migration workflow after 0004 and before serving the updated CRM. Do not use `drizzle-kit push` against the intentionally empty schema. No prior migration is rewritten and no historical table or column is removed.

The migration creates `project_original_budgets`, `project_materials`, and `award_estimate_project`. Original budgets are writable only through the checked award transaction. The RPC is SECURITY DEFINER with explicit authenticated-user and estimating/project permission checks; direct client budget inserts have no grant or policy. Project material insert/update uses RLS and database guards. Baseline and captured-rate edits are blocked independently of the UI. The RPC serializes on the estimate, relevant opportunity/property and target project; unique constraints prevent repeat award records.

Backfill preserves historical quantities before adding a NOT VALID check: new writes must meet the quantity/rate rules. Review any invalid older quantities before separately validating that constraint. Old requirements/allocation write endpoints reject changes after migration, preventing a stale calculator from creating a competing project plan. Global warehouse quantities are left untouched.

## Validation

- `npm test`: 79 tests pass across eight suites, including 21 new PostgreSQL workflow tests using PGlite and the real estimating migrations, project table and legacy material definitions.
- Tests cover acceptance/permission checks, transaction rollback, repeated awards, original-budget protection, scope selections, all material responsibilities, duplicate legacy allocations, distinct units, unknown rates, direct-write restrictions, captured prices, optimistic progress updates, archive/restore, activity history and completion/reopen.
- TypeScript and the production client/server build pass against the latest website source. Focused lint has zero errors and two existing Fast Refresh export warnings in the project-list route.
- Multi-session production contention and the actual Supabase deployment have not been exercised by these embedded database tests.
- The earlier browser security policy rejected the local fixture preview. No alternative browser path was used. Authenticated desktop/mobile, role-specific and proposal print acceptance remain open; a successful build is not presented as visual verification.

## Remaining work

1. Apply 0005 in the normal test environment. Compare each legacy project's quantity/allocation totals to its preserved source records. Confirm old stock links redirect and no warehouse totals appear in current screens.
2. Walk through accepted estimate → confirm project budget → Manage materials → allocate/use → complete/reopen, using owner/estimator/PM/field and read-only roles. Verify responsive tables and dialogs on desktop and mobile.
3. Add a deliberate reconciliation workflow before attaching an accepted budget to an existing job that already has material tracking. This update blocks that attachment instead of resetting progress or duplicating requirements. A related empty project can be selected explicitly; its previous financial header is preserved in the budget snapshot.
4. Continue the planned change-order cost/budget workflow, labor/subcontractor actuals and document/contract management. These are not implied by the material-value tracking in this update.
5. Close the existing Sprint 15/16 live acceptance items and continue the individual lead/opportunity workflow simplification.
