# DPG CRM — Sprint 15 checkpoint

Recovered from `main` commit `42221b77b49cf840908599ad6e548a081eebc86d` on September 19, 2026. The existing implementation already contains Sprints 13–15 and a later proposal UI commit. This change repairs that implementation; it does not restart the application or implement Award Project.

**Status: local integrity repairs are verified; the original Sprint 15 acceptance gate remains open for the deployed walkthrough.** No live database migration, customer-data mutation, deployment or merge was performed.

## What was recovered

The governing plan is `.lovable/plan/dpg-crm-1-0-estimating-bid-development-evolution-2026-09-19.md`. It requires a checkpoint after Sprint 15 before Sprint 16.

| Sprint | Source implementation present | Verification boundary |
| --- | --- | --- |
| 13 | Properties, materials/classes/units, vendors/rates, factors, cost categories and settings | Source and additive migration inspected; production catalog completeness not verified |
| 14 | Labor classes/rates, subcontractors, estimate versions/scopes/cost lines, locks and audit hooks | Original migrations plus repair migration exercised in PostgreSQL via PGlite |
| 15 | Bid workspace, shared calculations, scope responsibilities, allowances and target economics | Calculation and database regression checks pass; live UI walkthrough remains pending |
| Later existing work | Proposal page and lifecycle controls | Existing pricing/type errors repaired where they affected the bid checkpoint; full branded document engine remains unfinished |

## Repairs in this change

- Optional/alternate inclusion now lives on each scope as `is_selected`, survives reloading and revisions, and cannot be changed on a locked version. Existing rows default to false because previous browser-only selections cannot be recovered from the repository.
- Scope factors now appear in financial reconciliation and target economics. Materials, labor, other costs and profit reconcile to the selling price.
- Cost lines can be edited in place, including quantity, labor duration, rate, waste and responsibility. Zero quantities no longer silently become one subcontract unit or one labor day/worker.
- Vendor selection uses matching units; current rates outside their effective dates are filtered out. Selecting another vendor can explicitly refresh the line rate without changing master data.
- Category and scope-factor totals expose their contributing lines and calculation steps. Cost targets display overspending as unfavorable and profit above target as favorable.
- Load/mutation errors are surfaced instead of turning failed queries into a zero-cost estimate. Review/approval saves the currently calculated totals with the status change.
- Revisions use a single permission-checked PostgreSQL transaction. It clones scopes, selections, quantities, snapshotted rates, factors and totals, remaps their identifiers, and leaves the source version unchanged. An injected failure proves the copy rolls back completely.
- Database guards reject reopening locked versions, editing their snapshots, reparenting records out of them, deleting them directly or by parent cascade, and linking factors across versions. Accepted versions are permanently locked.
- Estimate component changes produce audit entries. Numeric/type constraints reject invalid new inputs without retroactively rewriting historical data.
- The pre-existing proposal page reads the persisted scenario. Exact cent allocation preserves the quoted selling price across base scopes, options and selected alternates; flat project charges are not duplicated per scope. Internal descriptions no longer serve as customer-description fallback. Six pre-existing TypeScript errors were fixed.

## Migration and schema

| File | Purpose |
| --- | --- |
| `0000_add_estimator_role.sql` | Existing estimator role extension |
| `0001_estimating_foundation_part1.sql` | Existing nine foundation tables: properties, units, material classes, vendors, materials, vendor rates, cost categories, factors, company settings |
| `0002_estimating_foundation_part2.sql` | Existing nine estimating tables: labor classes/rates, subcontractors/rates, estimates, versions, scopes, cost lines, factor applications |
| `0003_sprint15_integrity.sql` | New scope selection column, stronger guards/validation, component audits and transactional revision function |

The Drizzle migration journal includes 0003. Apply it through the existing migration workflow after 0002 and **before** serving the updated workspace. Do not use `drizzle-kit push` or regenerate the intentionally empty `drizzle/schema.ts` to apply this change. No table or column is dropped. Historical migration files are unchanged. `NOT VALID` checks enforce new writes while preserving existing records; existing data still needs review before separately validating those constraints.

The new `clone_estimate_revision` RPC uses SECURITY INVOKER and the existing `can_write('estimating')` permission helper. It does not bypass existing RLS. Child writes lock their parent version to serialize against revision creation and locking. Multi-session production contention has not been tested in this embedded database environment.

## Routes and walkthrough

No routes are added or removed. Modified routes are `/os/estimating/$id` and the already existing `/os/proposal/$versionId`.

After the migration, verify this sequence with an authorized estimator account in the test environment:

1. Open an estimate from Bid Development. Confirm client, property, version and status.
2. Expand a scope, edit a material's quantity/waste/rate, and check the contributing line math in Financial summary.
3. Edit crew size and duration using the displayed labor unit. For a subcontract or hybrid scope, explicitly assign each component's cost responsibility. Execution method is a delivery label; it does not automatically reassign existing lines.
4. Select an option and an alternate, reload, and verify both remain selected for this version. Confirm another version keeps its own selections.
5. Save pricing, move to Internal Review, and approve. Confirm price, cost, profit, margin and markup match the workspace and that option/edit controls are locked.
6. Create a revision with a reason. Confirm the new Draft carries every scope, line, factor, selection and total. Change its quantities and verify the old version is unchanged.
7. Open the existing proposal page and compare its total to the saved selling price. Customer-description fields must be authored separately from internal notes.
8. Recheck Companies, Contacts, Opportunities, an existing Project, and Blog CMS with their normal roles.

Screenshots are unavailable for this checkpoint: the browser security policy rejected opening the local fixture preview. No production UI behavior is inferred from the successful build, and no screenshot is presented as verified.

## Los Altos results

`src/lib/estimating/los-altos.fixture.ts` is a fictional, repeatable $200,000 acceptance fixture. It creates no production records. It includes a self-performed driveway, a hybrid patio, a subcontracted pool, a kitchen allowance, an optional pergola, an alternate lighting scope and excluded owner furniture.

| Metric | Result |
| --- | ---: |
| Selling price | $200,000.00 |
| Materials borne by DPG | $26,348.80 |
| Labor borne by DPG | $11,600.00 |
| Equipment | $2,400.00 |
| Subcontracts | $78,000.00 |
| Allowances | $12,000.00 |
| Scope factors | $1,117.44 |
| Cost after scope factors | $131,466.24 |
| Project factors | $17,616.48 |
| Projected cost | $149,082.72 |
| Projected profit | $50,917.28 |
| Margin | 25.46% |
| Markup | 34.15% |

Tests cover quantity/waste/labor changes, a responsibility-aware switch to subcontract, optional and alternate inclusion, source preservation, vendor-rate changes, locked-state violations, factor references, approval validation and transaction rollback. The fixture is an acceptance test asset, not evidence of a completed live Los Altos job.

## Verification

- `npm test`: 43 tests pass in four files, including nine PostgreSQL integration tests using the real estimating migrations.
- `npm run typecheck`: passes across the application.
- `npm run build`: passes for the full client and server application, including existing CRM, Project and CMS routes.
- Focused ESLint checks with the pre-existing formatting rule disabled: no semantic errors or warnings in changed estimation code. Repository-wide Prettier formatting debt is not treated as a release pass.
- No production login, deployed workflow, PDF export, actual customer record, or role-specific CRM/Project/CMS interaction was tested. A successful build does not certify those operations.

## Remaining checkpoint work

1. Apply 0003 in the existing test/deployment workflow, then perform the authenticated walkthrough and capture screenshots.
2. Confirm existing catalog data, inventory-to-material mappings, configurable lists and all required admin controls against the live database.
3. Review the existing financial read policies before treating role-based financial privacy as complete: the original estimating tables allow SELECT to all authenticated users. This patch preserves those policies and tests the existing write boundary; it does not deliver configurable financial visibility.
4. Complete the branded proposal engine separately: the current page uses a company-name header rather than the configured DPG logo; its print CSS also hides header elements. Generated document storage, frozen branding and a verified customer PDF are still outstanding. The current proposal UI is not evidence of Sprint 16 completion.
5. Keep the original Award Project / Original Budget / execution / change-order roadmap intact. Those later sprints were not implemented here.

Do not mark the full Sprint 15 acceptance gate complete, or represent existing CRM/Project/CMS runtime regression testing as passed, until the live walkthrough is recorded.
