# DPG Agent OS validation, 4 December 2026

**Release decision.** The development branch passed local synthetic validation. Employee onboarding remains gated on the staging checks below. The checkout started at `22405d52bbf764616399e4d4f9075c9a515347d5` on `agent-os/sprint-01-core`. The results below include the fixes accompanying this report.

## Application checks

| Check | Executed result |
| --- | --- |
| `bun install --frozen-lockfile` | Bun 1.4.5 installed 737 packages from the existing lock, including Lovable's Vite configuration. The existing registry URLs worked with network access enabled. The lockfile and registry configuration required no edits. |
| `bun run build` | Vite 8.1.5 built the client, SSR and Nitro Cloudflare module output. The route generator registered `/os/agents` in the tracked route tree. Large chunk warnings, deprecated TanStack input validators and a Shiki WebAssembly fallback appeared during the build. |
| `bun run typecheck` | TypeScript completed with exit code 0 after route generation. |
| `bun run test` | The starting revision passed 246 tests. The final revision's code passed all 247 tests in 32 files with Vitest 5.0.1. An intermediate run exceeded the default 10-second PGlite setup-hook timeout under concurrent load. Only that fixture's setup allowance was increased to 30 seconds. |
| Running application | Chromium 156 opened the authenticated Agent Center in Vite on loopback. Independent HTTP requests to all four agent paths with pilot mode disabled returned HTTP 503, code `PILOT_DISABLED`, and `Cache-Control: no-store`. |

To repeat the repository checks, use Node 24 and Bun, provide synthetic loopback values for the server and Vite Supabase URL and publishable key, set `DPG_AGENT_PILOT_MODE=disabled`, then run the four commands above in order. The committed integration case in `src/lib/agent-core/persistence.test.ts` runs with the full suite or with `bun run test src/lib/agent-core/persistence.test.ts`.

## Agent Core and protocol results

- Registry tests verified all 26 operation definitions, their Ask DPG adapter names and all 11 approval-gated writes. Scoped discovery and execution tests covered input validation, scope denial and audit failure. The local clients were configured for one read, `sales_pipeline`. The Operator rejected an external write with HTTP 403 and the MCP SDK received a tool error for the same operation.
- The sales pipeline used a 500-row limit and discarded query errors. It now uses the existing counted, ordered pagination helper. The new integration case returned 501 synthetic opportunities worth 12,525 in total. A failed business query produced a failed execution with a sanitized error. The fixture also verified six persistent audit events across the two successful reads and one failed read.
- PGlite applied the private schema and exercised the metadata role under RLS. Tests covered rollback on failed rotation, stale revision and owner denial, single terminal audit events, denied audit updates, denial of ordinary authenticated access, and 60 successful reservations followed by denial in the same database minute.
- Credential tests covered digest-only storage, lifetime limits, expiry, inactive or demoted employees and revocation. Encryption tests covered round trip, wrong key, modified attribution, tampering and expiry. SQL tests verified grant invalidation on rotation and revocation and purging of expired grants.
- A separate disposable PostgreSQL 17.12 cluster ran both draft SQL files against synthetic auth and role tables. The application's postgres.js driver connected with certificate verification using a dedicated login inheriting the metadata role. The test checked TLS on the database session. Two competing rotations at the same revision yielded one success. Database-backed verifier checks denied an aged session, an expired session, a banned employee and a removed owner role.
- The official TypeScript MCP SDK 1.32.2 completed a Streamable HTTP handshake, listed the single reviewed read and called it over loopback. Its result matched the synthetic business record. The Operator accepted a valid delegated token and returned 401 after revocation. These runs used the production handler composition with a local synthetic Auth/PostgREST responder and real private PostgreSQL tables.

## Agent Center results

- A Playwright browser run exercised the real route with controlled HTTP responses for loading, unavailable, retry, empty connections and activity, mutation conflict, recovery and non-owner access. It selected Claude, changed scopes and credential lifetime, gave consent, created a connection, copied and dismissed the one-time token, authorized a session, rotated the credential, reloaded and revoked. Layout checks found no document-level horizontal overflow at 320, 390, 768 and 1440 pixels. An intermediate browser run hit its five-second post-reload assertion timeout during the concurrent build. The complete run passed using a 30-second browser assertion allowance.
- A second mobile run connected the real page's management requests to the local runtime over HTTP. The page created, authorized, rotated, reauthorized and revoked a connection in native PostgreSQL. Independent Operator requests checked both tokens before and after these transitions. The page also displayed the activity from the SDK read.
- The owner-specific component now unmounts its one-time credential state when the rendered owner changes. Loading has a distinct heading, backend authorization failures surface to the owner, long connection labels wrap and the copy button respects Clipboard API availability. The existing OS shell, cards and typography are retained.
- Browser assertions checked issued agent tokens against console output, cookies, local storage and session storage. Credential dismissal and reload removed the reveal. A scan of 22 local application, test and PostgreSQL logs found zero issued-format agent tokens. Explicit Copy placed the token in the clipboard as requested. These checks cover the local application surfaces exercised.

## Staging gates before employee onboarding

1. Provide a separately authorized synthetic Supabase staging project and the intended hosting runtime. Apply and inspect the two SQL drafts there. Verify deployed Auth and business-table RLS with multiple identities, inherited grants, metadata-login isolation, audit immutability and the actual data each reviewed operation returns.
2. Exercise real sign-in, MFA step-up, sign-out, account disablement, role changes, inactivity and session expiration. The local responder supplied synthetic verified identities. Hosted Auth policy and real provider interoperability still require evidence.
3. Verify the target runtime's TLS/direct PostgreSQL connectivity, secret injection, dedicated role and connection pool. The Cloudflare artifact was built locally. The native wire tests ran on Bun. Test the deployed request path, encryption-key rotation, delegation and bucket cleanup, distributed pre-auth throttling and log redaction on staging.
4. Review each proposed read for scope, field visibility, pagination and error handling before adding it to the allowlist. The 501-row test covers sales pipeline. Counted pagination can detect changing counts or duplicate records but does not provide a transactionally consistent business snapshot.
5. Exercise the chosen provider's authentication and transport with a synthetic client on staging. Record acceptance and Dave's authorization before issuing employee credentials. Keep external writes disabled.

Operational setup and required environment variables are in the [staging runbook](./staging-runbook.md).
