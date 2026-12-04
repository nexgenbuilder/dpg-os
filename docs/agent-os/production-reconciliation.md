# Production reconciliation runbook

This document records the preparation branch and the original release requirements. See [unified candidate validation](unified-release-validation.md) for the reconciled branch, migration 0032 evidence, migration 0064 and executed acceptance results.

## Pinned sources

- Common Git ancestor: e52bbc5f1aea9e08f32d8469830270e2acc697ab (Oct 27).
- Actual Lovable project revision: 7da4948c37762cb72d0fcbc57089bd287bd7bfd7.
- Recovered source snapshot: release/lovable-live-recovery @ 5132418886319e9faf06353e20b569d455e002be. All 185 changed paths from Lovable diff reconstructed against the common ancestor; separate non-production branch.
- Stabilized integration: agent-os/external-agent-integration @ d9e9c0cf379d4326a2e7ff09764d479a91cc7586 (PR #14). Codex's documented local results are valid for this branch, not for the reconciled application.

## Observed production state (read-only)

Lovable Cloud database enabled, PostgreSQL 17.6. Drizzle history has 35 rows, matching every timestamp in recovered 0000–0034. No agent private connections, itemized receipt evidence table, effective expense view or workforce roster table exists yet. Eleven of twelve Lovable-specific migration file SHA-256s match recorded production hashes; **0032_media_comparisons_and_record_media differs**. Current Lovable file matches the two accessible December 1 edit revisions. Investigate recorded original bytes and actual post-0033/0034 schema; do not rewrite applied history, fabricate ledger entries or replay already-applied scripts. Common 0000–0022 timestamp/tag identity verified, full byte hashes still need verification.

Production has extra admin role, onboarding fields, expense approval/recurrence/OCR columns, timesheet uploads/entries, work orders, document templates, messaging and media tables. The live can_write/is_admin functions include admin. Review self-activation/role escalation, active employee authorization and owner-only external operations explicitly; do not expand external scopes merely because a role exists. Preserve original expense approval semantics; avoid recognizing pending/rejected costs or counting a purchase twice, decide documented effective cost behavior with fixtures. Preserve legacy timesheets and correction lineage; do not create duplicate payroll expenses or infer worker identity by name. Expense receipt storage bucket does not exist; provision private bucket through supported storage path only after review. Existing live records were not read or changed.

## What this branch contains

This is a **migration preparation reference**, built on the recovered Lovable source, not a combined application. Original live 0000–0034 files/snapshots/journal entries retained verbatim. All 29 integration SQL blobs are copied byte-for-byte under fresh tags 0035–0063 with original chronological timestamps. Only the first appended snapshot prevId is connected to live snapshot 0034; remaining snapshot blobs are reused. Mapping in production-migration-map.json. This ordering has not been executed; overlapping schema, grants, triggers, admin role, expense approval and storage must be reviewed first. No live DDL. Do not publish this branch or merge it into main.

## Unified application integration (Codex)

1. Fetch all refs. Create a working release branch from stabilized integration; merge release/lovable-live-recovery with --no-commit --no-ff and resolve actual conflicts using the shared ancestor. Use the migration directory from release/unified-migration-prep as the ordering reference, remove obsolete duplicate tag paths, then resolve any semantic SQL incompatibilities with reviewed forward migrations. Do not change any previously applied live SQL bytes or timestamps. Update test/fixture/script references from old agent tag to new tag using production-migration-map.json; update native baseline for actual Lovable 0000–0034 and then pending 0035–0063, with appropriate production-shaped synthetic Auth/Storage schema. Keep historical test evidence labeled original tag numbering.
2. Review all 32 jointly changed paths (13 migration metadata, 19 app/config) and use generated type union from actual merged schema. Regenerate routeTree from all routes. Preserve Lovable team messaging, documents, client share, onboarding/password reset, SOPs, work orders, media tools, public SEO, and existing manual workflows. Preserve agent registry, OAuth replay fix, role boundaries, financial and workforce functions. Do not restore Ask DPG as the external agent architecture. Reconcile package lock without dependency upgrades. Do not simply choose ours/theirs on auth, type generation, role navigation, approval or finance.
3. Native PostgreSQL acceptance must use production-shaped baseline, including existing expense approval and legacy timesheets, auth role enum and storage relations; verify no destructive changes, no duplicated ledger entries and all gate defaults false. Run frozen Bun install, acceptance, native suite and browser smoke checks; include new end-to-end checks for the preserved Lovable workflows and the combined cost/approval semantics. Confirm storage permissions, migration hashes/order and MFA/OAuth boundaries. Address recorded 0032 hash drift before release. Record actual test evidence.
4. Only after merged candidate acceptance, confirm Lovable GitHub synchronization/branch target, backup/rollback and maintenance plan, verify production pending list and migrate using Lovable's tracked Drizzle mechanism (not ad hoc direct DDL). Publish approved merged revision only after required schema is ready. Keep paid AI and external agent gates disabled until hosted Auth, storage, runtime metadata role, owner identity, provider/client compatibility, credential remediation and rate limiting validated.

## Jointly changed app/config files

- package.json
- src/components/os/os-financial-record.tsx
- src/components/os/role-workspaces.tsx
- src/integrations/supabase/types.ts
- src/lib/assistant/chat.server.ts
- src/lib/assistant/context.server.ts
- src/lib/assistant/prompt.server.ts
- src/lib/assistant/tools.server.ts
- src/lib/os-nav.ts
- src/routeTree.gen.ts
- src/routes/_authenticated/os.communications.tsx
- src/routes/_authenticated/os.estimating.$id.tsx
- src/routes/_authenticated/os.financials.tsx
- src/routes/_authenticated/os.notifications.tsx
- src/routes/_authenticated/os.projects.$id.tsx
- src/routes/_authenticated/os.projects.index.tsx
- src/routes/_authenticated/os.reports.tsx
- src/routes/_authenticated/route.tsx
- src/routes/auth.tsx

Production data, schema, releases, PR #14 and main left unchanged.
