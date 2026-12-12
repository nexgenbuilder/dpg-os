# Independent integration recheck, December 7

**Hold release of the human estimate revision and approval workflows.** Two native checks reproduce pricing-question loss or approval with unresolved blockers. The agent revision preserves those questions and the other findings from the first independent review have been corrected at this checkpoint.

Tested application commit `b36facfbd63f2d0a555ceda0b88c86dc5e66db0b` in a separate checkout of `nexgenbuilder/dpg-os`. PR #3 had already merged. The follow-up changes add validation cases and this report. All SQL writes used a disposable Unix-socket PostgreSQL 17.12 cluster with synthetic identities. The tests exercised the real portal RPC and database status updates under the authenticated role. They did not use a browser, connect employee credentials or perform hosted acceptance.

## Execution

Run as a non-root user with Node 24.22.3, Bun 1.3.3 and PostgreSQL 17.12. Set `PGBIN` to the directory with initdb, pg_ctl and postgres if pg_config is unavailable.

| Checkout | Command | Observed result |
| --- | --- | --- |
| Unmodified integration head | `sh scripts/agent-os/validation/run.sh` | Exit 0. Frozen install, TypeScript and production build passed. Standalone Node tests passed 42/42 plus 48/48. Vitest passed 524/524 across 85 files, including PGlite. Native candidate checks passed 24/24. |
| Integration head plus this PR's six assertions | `sh scripts/agent-os/validation/native.sh` | Exit 1. 28 native candidate groups passed, 2 failed. The baseline migration, finance, workforce, RLS, MFA and OAuth suites also passed. |

The passing cases include rate discovery through the unprepared postgres.js transport, catalog evidence, revision fingerprints, scope remapping, customer-safe proposal output, workforce transactions and finance reconciliation. The metadata-role scope expansion check verified revision rebinding and preservation of the original synthetic credential and expiry. Hosted scope expansion and external provider connectivity remain unverified by this run.

## High-priority release blockers

1. **A human revision drops open pricing questions.** The fixture starts with one version-wide and one scope-specific open question. Calling the same authenticated RPC as the portal creates the new draft with zero questions. The portal calls `clone_estimate_revision`, whose current body copies scopes, lines and factors. The agent revision correctly copied both open questions, remapped the scope, preserved authorship, left answered/dismissed questions on the source, and retained source history. Add a forward migration for the human RPC that shares or matches the agent's question-copy semantics. Recheck existing drafts separately. [Portal call](../../../src/routes/_authenticated/os.estimating.$id.tsx#L253) · [Clone implementation](../../../drizzle/migrations/0003_sprint15_integrity.sql#L179)
2. **The portal can approve a version with open pricing blockers.** With two open blocking questions present, an authenticated owner moved a positive-price version from draft to internal review and then to approved. PostgreSQL returned APPROVED; the fixture rolled the transaction back. The portal's status action checks selling price, and the database transition accepts the approval. Add a transactional database guard for open blocking questions, serialize the decision with question changes, and surface the unresolved items at the approval button. Verify both concurrent orderings and the successful path after resolution. [Portal approval](../../../src/routes/_authenticated/os.estimating.$id.tsx#L210) · [Database transition](../../../drizzle/migrations/0003_sprint15_integrity.sql#L98)

Four new native groups passed. A human question edit invalidated a genuinely reviewed fingerprint, a cross-version scope assignment was rejected, an overlapping agent revision waited for the human edit and then rejected its stale input, and the agent clone retained scoped and unscoped questions correctly. The two failing groups are deliberately ordinary assertions so the local runner continues to flag the release blockers.
