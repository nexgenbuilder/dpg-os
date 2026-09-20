# DPG OS — Sprint 16: Version history & branded proposals

Scope: Sprint 16 only, built on top of the revamped CRM UI from the GitHub branch (simplified navigation, owner/estimator home, estimate discovery). The Sprint 15 acceptance walkthrough stays open in `roadmap.md`/`docs` and is not part of this sprint. All UI follows `docs/crm-ui-direction.md`: sentence-case labels, one primary action per page, existing charcoal/orange identity, existing routes unchanged.

## 1. Estimate version history & comparison

In the bid workspace (`/os/estimating/$id`):

- A "Version history" panel listing every version of the estimate: version number, status, revision reason, selling price, projected cost, margin, date, and which version it was revised from.
- Side-by-side comparison of any two versions: scopes (with commercial class and selection state), cost totals by category, factors, selling price, profit, margin/markup — differences highlighted.
- Locked versions stay read-only everywhere; "Create revision" remains the only way to branch from a locked version and produces a new Draft (already repaired to be transactional on the branch — verified with tests).

## 2. Proposal entry points

- A "Proposal" button on the estimate workspace, enabled once a version is Approved, Sent, or Accepted.
- The same action in the version-history panel per qualifying version.
- Both open the existing proposal page (`/os/proposal/$versionId`).

## 3. Branded proposal document

- Use the configured DPG logo and company branding (name, address, phone, email) from company settings instead of the placeholder header; fall back to a clean text header when branding is not configured.
- Fix the print CSS so the logo and branding appear on the printed page (current print rules hide header elements).
- Freeze a branding snapshot (logo, company details, effective pricing inputs) onto the proposal at generation time so a reprint months later matches what the customer received, even if settings change.
- Keep the customer-safe whitelist strict: no internal unit costs, vendors, subcontractors, labor rates, factors, margin or markup ever render — enforced in `src/lib/estimating/proposal.ts` and covered by tests.
- Proposal content: prepared-for (contact/company/property), scope of work, base contract price, options and alternates with checkbox selection, allowances at original amounts, exclusions, presented total, signature lines.

## 4. Verification

- Extend the existing vitest suite (43 tests) with tests for the branding snapshot, version comparison math, and the whitelist.
- Typecheck + production build.
- Playwright walkthrough (authenticated, using the owner account): open the Los Altos estimate, view version history, compare two versions, open the proposal from the workspace, toggle an option, print-preview the branded document, and confirm no internal numbers leak. Screenshots at desktop and mobile.
- Spot-check that existing CRM, Projects, Blog CMS, media and appearance pages still work after the changes.

## 5. Stop point

Stop after Sprint 16 with a summary: routes added/changed, version-history and proposal walkthrough with screenshots, test results, known limitations. Sprint 17 (Award Project / Original Budget) waits for your review.

## Technical details

- No new database tables expected; if the branding snapshot needs a column it will be an additive nullable `jsonb` on `estimate_versions` via a new migration (no drops, no renames).
- All pricing derives from the shared engine in `src/lib/estimating/calc.ts` — no financial formulas in components.
- The branch's `0003_sprint15_integrity.sql` migration is already reflected in the schema; no migration action is needed for this sprint beyond the optional snapshot column.
