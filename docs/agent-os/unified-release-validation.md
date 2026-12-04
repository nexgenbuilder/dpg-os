# Unified release candidate validation

## Source and migration identity

The release branch combines stabilized integration `d9e9c0cf379d4326a2e7ff09764d479a91cc7586` with recovered application `5132418886319e9faf06353e20b569d455e002be`. The recovered tree represents Lovable revision `7da4948c37762cb72d0fcbc57089bd287bd7bfd7`. Migration preparation reference `23641f4743fc9302f8a32170d52babf357815a20` supplies the complete 0000–0063 sequence.

Read-only hosted metadata inspection found 35 applied journal rows. All 35 timestamps and 34 exact SQL file hashes match the recovered files. Migration 0032's recovered SHA-256 is `a345792bb767cf639bae157333283e5d142f162590f660cd57d41ae31bc4b433`. Appending one newline produces the recorded SHA-256 `7cff4c02238ed8e4a360caca6074e425a9da43cc8a486692749e961cc90f226a`. The tracked historical SQL remains byte-identical to the preparation branch. The native fixture restores the single byte in its temporary copy before applying the baseline with Drizzle. It compares its actual journal against [the observed ledger](../../scripts/agent-os/native/live-journal.json).

The media catalog query produced 86 facts and fingerprint `1f18f3f2218e53369b56798579ad5f2e` on both hosted PostgreSQL 17.6 and disposable PostgreSQL 17.12. Its scope includes columns and defaults, constraints, indexes, RLS, policies, table grants, triggers and the comparison trigger function. [Catalog query](../../scripts/agent-os/native/media-catalog.sql)

The candidate has **65 tracked migrations**. Production is expected to need 0035–0063 plus the reconciliation migration 0064, **30 pending**. The native test applies 0000–0034 at their original migration boundaries, inserts a synthetic legacy record, applies the pending sequence and reruns the migrator. It checks every ledger hash and timestamp and the retained legacy record. [Migration mapping](production-migration-map.json)

## Reconciled behavior

- The route tree includes team messaging, documents, payroll, work orders, client sharing, onboarding, password recovery, media and public SEO alongside Agent Center, estimating, reporting and workforce management. OAuth request continuity survives the recovered sign-in flow.
- The portal keeps its recovered tools. External discovery goes through the separately reviewed registry. An active administrator retains portal administration. Owner-only pilot authority, role changes and expense approval have separate checks.
- Posted purchases enter the existing approval queue. Only approved purchases enter financial totals, including their project splits. A rejected purchase contributes zero. Changing approved purchase amounts requires a new review. Receipt evidence and the parent expense continue to describe one purchase.
- Legacy timesheets remain in their original ledger. New corrections identify a predecessor, concurrent corrections cannot replace the same entry twice and no employee identity or payroll expense is inferred. Weekly summaries exclude superseded entries and surface unlinked historical corrections. Workforce costs remain estimates until linked to reviewed expense evidence.
- The public Supabase types were regenerated from the disposable unified database. Type refinements describe non-null view projections, nullable RPC parameters and publication fields populated by the database trigger. The recovery branch's Lovable runtime package version and matching lockfile entries are retained.
- The existing provider key alone cannot enable paid calls. Paid gateway access requires the server-only `DPG_PAID_AI_ENABLED=yes`. Receipt scans, timesheet scans and agreement drafts also require their respective server opt-ins. Leave all unset or disabled during reconciliation.

## Executed checks

- Frozen Bun installation used Bun 1.4.5 with the committed lockfile. No dependency changes were requested by the installer.
- Full `bun run acceptance` exited 0. All 48 standalone policy tests and 445 Vitest tests across 74 files passed. TypeScript and the production build exited 0. The build reported existing TanStack input validator deprecations and a bundle-size warning.
- The native suite ran against a private Unix-socket PostgreSQL cluster with synthetic identities, Auth RLS, Storage objects and hosted-style default grants. It verified the journal replay, legacy payroll preservation, concurrent workforce and financial transactions, receipt duplicate handling, declared database gate defaults, effective expense amounts, authorization, MFA, scoped MCP access, credential renewal/replay and employee/company disconnection. Additional employee-session transactions verified direct-message isolation, work-order and share-link creation, document administration, disabled administrator boundaries and concurrent corrections.
- Chromium ran at 1440, 768 and 390 pixels against the local application and synthetic services. Receipt command, workforce and manual intake interactions passed at all three widths. Mobile checks covered recovered work orders, payroll, document library, the new-conversation dialog and consent through the registered callback. The limited-role receipt oversight check passed.
- The native suite verifies SQL behavior with simplified managed-service relations. Browser tests use a mocked Auth/PostgREST boundary. Hosted MFA delivery, third-party OAuth clients, private object uploads, client document delivery and paid model results require separate hosted acceptance.

### Reproducing the checks

From the candidate checkout, use a Bun-capable environment with Node 24, PostgreSQL 17 binaries and Chromium. Set the Supabase URL and publishable key to synthetic loopback fixture values for browser testing. The browser harness intercepts the fixture API. Install Playwright in the test environment if it is unavailable.

```sh
bun install --frozen-lockfile
bun run acceptance
PGBIN="$(pg_config --bindir)" sh scripts/agent-os/native/run.sh
# With the fixture-configured application running on the selected loopback port
DPG_SMOKE_PORT=3011 CHROMIUM_PATH=/usr/bin/chromium node scripts/agent-os/browser-smoke.cjs
```

### Hosted configuration requiring review

| Configuration | Operator action before activation |
| --- | --- |
| `DPG_AGENT_METADATA_DATABASE_URL` | Supply a server-only TLS connection for the designated runtime login on the original project. Verify its private metadata role membership and the scoped lookup policies with Auth RLS enabled. |
| `DPG_AGENT_PROJECT_REF`, `DPG_AGENT_ORIGIN`, `DPG_AGENT_OWNER_ID`, `DPG_AGENT_REVIEWED_TOOLS` | Confirm the original project, exact HTTPS origin, existing owner UUID and approved read scopes. |
| `DPG_AGENT_ENCRYPTION_KEY` | Provision a server-only 32-byte hexadecimal key through Lovable secret management. Record recovery and rotation ownership outside the repository. |
| `DPG_AGENT_OAUTH_CLIENTS` | Review exact registered client IDs, resources and redirect URIs before approving the separate OAuth gate. |
| `LOVABLE_API_KEY`, paid AI flags | Retain secret handling in the hosted runtime. Leave the paid gateway gate and per-feature flags off pending separate authorization. |

## Before an authorized rollout

1. Verify that Lovable tracks the intended Git revision and branch. Obtain a restorable database backup, retain the previously published application revision and agree on the maintenance window and restore procedure.
2. Read the hosted migration history again. Stop on drift from the 35-row ledger or on an unexpected pending tag. Use Lovable's tracked Drizzle mechanism with the approved sequence. Do not replay the 35 applied scripts or edit their history.
3. Confirm the private receipt bucket and supported Storage policies, object size and MIME restrictions. Verify private metadata role grants, Auth RLS, the owner identity, fresh MFA and employee status with controlled test identities before issuing credentials. Resolve any existing credential exposure and verify server-only secret handling.
4. Keep external read/write activation, employee enrollment, durable credentials, OAuth, task proposals, paid AI, PDF processing, receipt posting, allocation and batch release gates disabled pending explicit approval. Confirm edge rate limiting and individual client compatibility before changing any agent gate.
5. After authorized schema application, repeat smoke checks on the approved hosted revision. If a check fails, hold publication, preserve audit evidence and use the reviewed application rollback or database restore procedure as appropriate.

This validation used local synthetic records for writes. Hosted inspection was limited to migration and catalog metadata.
