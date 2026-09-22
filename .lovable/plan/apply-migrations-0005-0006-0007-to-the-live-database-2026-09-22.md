# Apply migrations 0005 → 0006 → 0007 to the live database

## Do we need to do this through Lovable?

Yes. The CRM runs on this project's Lovable Cloud database, and the only safe way to change its schema is the journal-based migration workflow built into Lovable — the same path migrations 0000–0004 already took. Running the SQL anywhere else (or by hand) would bypass the migration journal, so the database and the code's expectations would drift apart. No external dashboard or manual SQL editor step is needed.

## Current state

- `drizzle/migrations/` already contains `0005_project_materials_and_award.sql`, `0006_existing_project_reconciliation.sql`, and `0007_project_change_orders.sql`, and the journal lists all three — these files came over with the GitHub work.
- However, part of the earlier 0003 repair was never applied to the live database: the `clone_estimate_revision` function and five check constraints (`estimate_scope_quantity_valid`, `estimate_version_totals_valid`, `estimate_line_inputs_valid`, `estimate_line_class_valid`, `estimate_factor_inputs_valid`) are missing there. Until they exist, "Create revision" errors in the app, and 0005–0007 assume that foundation.

## Steps

1. **Finish the 0003 repair** — apply a completion migration containing only the missing pieces: the five check constraints above (with `NOT VALID` where existing rows might violate them, per the repo's intent) and the `clone_estimate_revision` SECURITY INVOKER function, taken from `drizzle/migrations/0003_sprint15_integrity.sql`. Skips `estimate_scope_class_valid`, which already exists.
2. **Apply 0005** (`project_materials_and_award`) — creates `project_original_budgets`, `project_materials`, and `award_estimate_project`, with RLS, grants, and baseline guards — submitting the repo file's SQL byte-for-byte through the migration tool.
3. **Apply 0006** (`existing_project_reconciliation`) — adds `reconciled_to_id`, `project_material_reconciliations`, and the preview/reconcile RPCs, byte-for-byte.
4. **Apply 0007** (`project_change_orders`) — change-order cost/review/revision fields, immutable `change_order_events`, and the revision-aware RPCs, byte-for-byte.
5. **Verify** — confirm each migration applies cleanly in order, confirm the generated types refresh, then run the vitest suites and a production build, and spot-check that the Projects, Materials, Estimating, and change-order screens load without the "schema pending" fallback.

## Notes

- No existing data is deleted; all three migrations are additive and preserve legacy records, per the checkpoint docs.
- If any migration reports conflicts with objects already on the live database, I'll stop and report rather than forcing it.

## Technical details

- Tool: Lovable Cloud journal-based migration tool (`lov_database--migration`), one call per migration file, in order 0003-completion → 0005 → 0006 → 0007.
- SQL is passed byte-for-byte from the repo files so the journal records match the codebase exactly.
- After success, `src/integrations/supabase/types.ts` is regenerated automatically by the tool.
