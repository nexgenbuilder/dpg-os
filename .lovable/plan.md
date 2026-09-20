# DPG OS — Sprint 15 acceptance + Sprint 16 completion

The GitHub branch work is now synced into this project: Sprint 15 integrity repairs (migration `0003_sprint15_integrity.sql`, transactional revisions, 43 tests) and the CRM UI simplification (new navigation, owner/estimator home, estimate discovery). This plan finishes the open acceptance gate and completes Sprint 16 on top of the revamped UI, respecting the direction in `docs/crm-ui-direction.md` (simpler screens, one primary action, sentence case, no redesign of what was just rebuilt).

## Phase 1 — Sprint 15 acceptance gate

1. Apply migration `0003_sprint15_integrity.sql` (scope `is_selected`, stronger guards, transactional `clone_estimate_revision`) — additive, no data deleted.
2. Re-run the full test suite (43 tests) and typecheck to confirm everything still passes after the merge.
3. Authenticated walkthrough of the acceptance sequence on the live preview, with screenshots:
   - Open an estimate, edit quantity/waste/rate, verify line math in the financial summary.
   - Edit labor crew/duration; assign cost responsibility on subcontract/hybrid scope lines.
   - Select an option and an alternate, reload, confirm selections persist per version.
   - Save pricing → Internal Review → Approve; confirm totals match and controls lock.
   - Create a revision with a reason; confirm the new Draft carries everything and the source is unchanged.
   - Open the proposal page and compare its total to the saved selling price.
   - Recheck Companies, Contacts, Opportunities, a Project, and Blog CMS still work.
4. Verify the revamped navigation, mobile drawer, search, and role visibility for owner and estimator accounts.

## Phase 2 — Sprint 16 completion (version history + branded proposals)

1. **Version history & comparison** in the bid workspace: a panel listing every version with status, totals, and date; side-by-side comparison of any two versions (scopes, totals, selling price, margin); "Create revision" stays the single way to branch from a locked version.
2. **Proposal entry point**: a "Proposal" button on the workspace and in version history, visible once a version is Approved/Sent/Accepted.
3. **Branded proposal document**: use the configured DPG logo and company branding from settings (replacing the placeholder header), fix print CSS so the logo and branding appear on the printed page, keep the customer-safe whitelist (no internal costs, vendors, margins or factors).
4. Save each generated proposal's branding snapshot with the version so reprints match what the customer received.
5. Proposal pages for the Los Altos test estimate reviewed in both light print layout and on screen.

## Verification

- Full test suite + typecheck + build.
- Playwright walkthrough (authenticated) of Phases 1–3 with screenshots.
- Confirm existing CRM / Projects / Blog CMS / media / appearance still work after all changes.

## Stop point

Stop after Sprint 16 and deliver a summary: migrations applied, routes added/changed, version-history and proposal walkthrough with screenshots, test results, known limitations, and confirmation existing modules still work. Sprint 17 (Award Project / Original Budget) waits for your review.

## Technical details

- Migration 0003 applies via the existing Lovable Cloud migration workflow; no `drizzle-kit push`.
- New UI follows `docs/crm-ui-direction.md`: sentence-case labels, one primary action per page, existing charcoal/orange identity, existing routes unchanged.
- All pricing derives from the shared engine in `src/lib/estimating/calc.ts` — no formulas in components.
- No schema drops; historical migrations untouched.
