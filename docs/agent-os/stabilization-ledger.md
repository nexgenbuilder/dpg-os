# Integration stabilization ledger

December 4, 2026 · PR #14 · `agent-os/external-agent-integration`

The fetched head was `c132a1049bdd7611b1033cf87a96954a8729a524`. This sprint used the repository checkout, synthetic identities, a local PostgreSQL 17.12 cluster and local browser fixtures. All application builds targeted the loopback Supabase fixture. Production configuration and hosted records were outside the run.

## Final acceptance

The final `bun run acceptance` completed with exit 0. All 48 standalone policy tests passed, TypeScript completed with zero diagnostics, all 392 Vitest tests passed across 62 files, and the production build succeeded. The application code includes the sign-in repair in `6a1a819`. The native suite also passed with the explicit field-role fixture in `fe324d8`. These results establish the local stabilization baseline for PR #14.

## Initial acceptance

| Stage | Checkpoint result | Correction |
| --- | --- | --- |
| Bun 1.4.5 frozen install | Exit 0, 758 existing installs checked across 871 packages. | The lockfile and dependency versions were preserved. A cold registry download is still unverified. |
| Standalone policy tests | Exit 0. Node 24.22.3 reported 15 file-level results. | Run the Node harness in one process to expose the individual 48 cases in the acceptance output. |
| Strict TypeScript | Exit 2 with 82 diagnostics. | Fixed response narrowing, dynamic record access, receipt ID and split-input types, task priority and optional runtime dependencies. |
| Vitest | Exit 1. 390 passed and two failed in the 392-test run. | Added the effective expense view to the financial mock and migration 0031 to the company overview fixture. Fixed the OAuth replay handling described below. |
| Production build | Exit 0. | The build emitted bundler warnings, including large chunks. |

The revoked-token assertion exposed an authorization issue. PostgreSQL applies the update policy when a query locks a row. Once consumed, an authorization code disappeared from the locking query, which prevented the server from verifying replay and revoking its issued connection. The store now locks pending codes and reads the immutable final binding of a consumed code under its SELECT policy. Revocation requires a verified client, redirect, resource, code, validity window and PKCE verifier. No grants or release gates changed. The first repair commit is `764574b`.

## Disposable database and transport evidence

Run `scripts/agent-os/native/run.sh` from the repository root as a non-root user with Bun, Node and PostgreSQL binaries installed. Set `PGBIN` to the PostgreSQL binary directory if needed. The script initializes a new private Unix-socket cluster, exercises it, stops it and removes its temporary directory. Supabase Auth and Storage relations and identity claims use local fixtures. Business tables, policies, views, triggers and functions come from the checked-in migrations.

| Executed check | Verified result |
| --- | --- |
| Supabase migration baseline, Drizzle 0000–0025, then journaled 0026–0051 twice | 26 pending migrations applied once. Both runs completed. The constrained work-reader role owns the bridge. Metadata can execute it without direct task reads. Anonymous and authenticated roles cannot execute it. |
| Scheduling and timekeeping | Concurrent inserts for one employee/day yielded one assignment. Confirmation and a revision succeeded. A second PostgreSQL connection waited on a concurrent period close and its late insertion was rejected after commit. The field identity could neither read closed periods nor schedule work. |
| Task approval | Cross-employee and AAL1 decisions updated zero rows. An AAL2 employee approval produced one audit entry. A concurrent approval waited for a revocation to commit, failed, and left the request pending with no task. |
| Financial transactions | Invalid receipt arithmetic rolled back. Concurrent identical posts produced one expense for $22.50, one receipt and one posting audit. A non-finance identity was denied. |
| Project expense allocation | A saved split was refused with the fixture publication gate off. With publication enabled only inside the disposable cluster, a stale revision was rejected. Two concurrent valid retries reconciled to $10.71 project cost and $11.79 overhead. |
| External authorization | The registered synthetic PKCE client reached the actual authorization, consent, token and MCP handlers. AAL1 approval was refused. A fixture AAL2 identity approved the registered callback. An enrolled employee discovered only the reviewed tool and read their assigned task after browser session deletion. Another employee’s task was excluded. Completed reads were audited. |
| Credential lifecycle | Refresh rotated access. Employee and pinned-owner company disconnects each denied subsequent access and renewal. Concurrent code redemptions and concurrent refreshes each produced one successful response and a replay rejection. The resulting token families were unusable. |

The native transport test invokes request handlers directly and substitutes a fixed Auth/PostgREST identity response. The database uses an unprivileged metadata login. The test does not contact an actual assistant provider. External Operator HTTP and MCP transport tests, persistent consent, task approvals, offboarding, expiration and revocation are also exercised by the repository Vitest suite.

## Browser evidence

| Workflow | Chromium result |
| --- | --- |
| Company receipt command, workforce scheduling form and itemized expense intake | At 1440, 768 and 390 CSS pixels, the range validation, incomplete employee form and add-line action passed. Each screen fit the viewport without page-level horizontal overflow. |
| Limited employee | A field-role fixture saw the restricted receipt oversight state. Database tests independently verified the underlying role boundary. |
| Mobile OAuth navigation | A signed-out visit retained the pending request through sign-in. The authorize button required explicit consent and navigated to the exact registered fixture callback. The test found detached Email and Password labels. Commit `6a1a819` connected each label to its input and specified autofill semantics. |

## Reproducing the application checks

Use Bun's frozen install and `bun run acceptance` with Node 22.16 or later, the pilot disabled, local Supabase URLs and synthetic publishable keys. For browser smoke tests, start the development server on 127.0.0.1 port 3010 with both Supabase URL variables set to `http://127.0.0.1:54321` and both publishable key variables set to a synthetic value. Then run `node scripts/agent-os/browser-smoke.cjs` with Playwright Test available on the Node module path. Set `CHROMIUM_PATH` to the installed Chromium executable if needed. This run used Playwright 1.65.2 and Chromium 156. Browser Auth, PostgREST and OAuth callback responses are synthetic.

## Outstanding release evidence

- Verify managed Auth, MFA, role grants, Storage bucket settings, object upload/restore and deployed runtime configuration in an explicitly authorized environment. Postgres fixtures store metadata and exercise SQL policies. They do not run GoTrue or the Storage service.
- Complete the actual registered provider flow and confirm its client/version, supported callbacks, renewal behavior and disconnect handling. Dynamic client registration is outside the implemented pre-registered client profile.
- Verify distributed pre-auth throttling, realistic data volume, query latency, production asset delivery and historical credential remediation before issuance. Verification of rotation, session invalidation and deployed bundle cleanup requires the deployment owner.
- Complete browser acceptance for retained originals, full split posting, pay-period correction and failure recovery against connected disposable services. Browser smoke checks use fixture responses. Timekeeping acceptance covers recorded wage estimates and period controls. Statutory payroll and disbursement are outside this implementation.
