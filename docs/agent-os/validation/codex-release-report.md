# Independent local release validation

**Release decision: HOLD.** The application compiles and builds. Three native candidate assertions and two existing Vitest tests fail. The most significant business defect is a revision that can shed a pricing blocker without answering the question. The runtime also fails to discover certain workforce tools and to deliver rate-discovery input to PostgreSQL.

## Checkpoint and reproduction

Tested `codex/release-validation` at `09d4689b5c9f5f51a0dc579c8e6b9fd7425bf202`. Its sole change from application checkpoint `8cd02614d3cf22a6a703e8214034c00e686297d3` is the assignment document. Findings are scoped to that application tree. The parallel integration branch advanced to `5069f0b` during testing. Its new application changes have not been validated by this run.

From the repository root on Linux, run as a non-root OS user with Node 24, Bun 1.3.3, and PostgreSQL 17 tools on PATH. If the native distribution has no pg_config, set PGBIN to its bin directory. The runner needs write access to its checkout, temporary directory and Bun cache. Use a clean validation checkout without hosted credentials.

```sh
sh scripts/agent-os/validation/run.sh
```

The driver continues through the independent stages and exits nonzero on a failed check. The native-only reproduction is `sh scripts/agent-os/validation/native.sh` after frozen installation. Each invocation initializes a fresh cluster, disables TCP listening, rejects host authentication, restricts the Unix socket directory to the test user, seeds synthetic records and tears down the cluster on exit. The owner credential is ephemeral. Baseline and OAuth fixtures run before the 13 explicitly ordered candidate/prerequisite SQL files. The harness executes SQL directly from the repository.

## Execution ledger

| Stage / command | Result | Evidence |
| --- | --- | --- |
| `bun install --frozen-lockfile` | PASS (0) | Bun 1.3.3, workflow pin. Initial clean install installed 737 packages. Lockfile unchanged. |
| `node --experimental-strip-types --test scripts/agent-os/*.test.mjs` | PASS (0) | 34 passed. Includes the smoke harness with a fixture fetcher, revision plans, proposal and workforce tests. |
| Standalone stage of `bun run acceptance` | PASS (0) | 48 passed. Node v24.22.3 with `--experimental-strip-types --experimental-test-isolation=none --test` and all discovered .test.mts files under src and scripts/agent-os. |
| `bun run typecheck` | PASS (0) | TypeScript 5.9.3, tsc --noEmit. |
| `bun run test` | FAIL (1) | Vitest 5.0.1: 512 passed, 2 failed, 84 files. Includes in-memory PGlite 0.5.8 tests. Both failures are in registry tests. |
| `bun run build` | PASS (0) | Vite client, SSR and Nitro production output generated. Build emitted deprecation/bundling warnings. |
| `bun run acceptance` | FAIL (1) | Standalone, TypeScript, Vitest and build stage exit codes were 0, 0, 1, 0 respectively. |
| Existing native `sh scripts/agent-os/native/run.sh` | PASS (0) | PostgreSQL 17.12. Ordered migration replay, concurrency, receipt integrity, workforce isolation, MFA, OAuth renewal/replay and disconnection. |
| Extended native `sh scripts/agent-os/validation/native.sh` | FAIL (1) | Same baseline plus native candidate SQL, 19 candidate groups: 16 passed, 3 failed. postgres.js 3.4.9. |
| Complete local runner | FAIL (1) | Propagates both the regression failure and the candidate failures. |

## Defects and reproductions

1. **High — blocking questions disappear from a new revision.** Create a priced estimate with customer, property and reviewed scope description. Add one open blocking question, confirm the proposal source counts one, then create a revision using the current fingerprint. The new proposal source reports zero (`0 !== 1`). Adding the question also leaves the fingerprint unchanged, making a previously reviewed snapshot appear current. Two distinct assertions fail. The snapshot hashes scopes, lines and factors, and the clone only walks those collections before writing its audit record. Include normalized pricing-question evidence in the fingerprint, clone unresolved questions with remapped scope IDs in the same transaction, and verify the revised proposal stays blocked. Reproduce with the two named question checks in the native runner. [Snapshot](../estimate-revision-workflow.sql#L29) · [Clone](../estimate-revision-workflow.sql#L75) · [Proposal gate source](../proposal-preview.sql#L20)
2. **High — rate-discovery arguments reach native PostgreSQL as a JSON string.** The real registry operation, a disposable metadata login and the driver's unprepared postgres.js parameter mapping reproduce `P0001: Requests must be an array`. Calling the same function with a native JSON array finds the expected catalog row. The registry stringifies requests before binding a jsonb parameter. Use one JSON serialization boundary, review other operations that stringify parameters, and regression-test both arrays and objects through that boundary. The failing native case mirrors the driver's binding code over a private socket. Hosted TLS and other transports were not exercised. [Operation](../../../src/lib/agent-core/rehearsal-operations.server.ts#L85) · [Driver](../../../src/lib/agent-core/postgres-driver.server.ts#L12) · [Reproduction](../../../scripts/agent-os/validation/candidates.mjs#L169)
3. **High — schema publication throws for three workforce reads.** The existing schema test reports `Unsupported string constraint.` Enumerating the actual registry identified `preview_workforce_hours`, `preview_workforce_schedule` and `read_workforce_period`. Their exact-length Zod strings reach a converter that handles only minimum and maximum constraints. Map exact length to equal JSON Schema minLength and maxLength, with per-operation discovery assertions. Reproduce with `bun run test src/lib/agent-core/rehearsal-operations.test.ts`. [Converter](../../../src/lib/agent-core/tool-schema.ts#L31) · [Declarations](../../../src/lib/agent-core/rehearsal-operations.server.ts#L33) · [Failed assertion](../../../src/lib/agent-core/rehearsal-operations.test.ts#L14)
4. **Medium — catalog coverage regression compares different sets.** The executor regression compares all 65 metadata names with 40 base operations. The additional 25 are rehearsal operations. Reconcile the intended catalogs with explicit registry membership and retain independent role/scope/activation assertions. Broadening the live allowlist would not fix this test's contract. Reproduce with `bun run test src/lib/agent-core/executor.test.ts`. [Failed assertion](../../../src/lib/agent-core/executor.test.ts#L21) · [Rehearsal registry](../../../src/lib/agent-core/rehearsal-operations.server.ts#L14)

## What passed in native PostgreSQL

- The migration fixture verified the journal and rerun, including workforce 0052–0055. Native human operations ran as authenticated with local fixture JWT claims and table RLS. Private reads ran under the metadata role; designated-owner, scope, revoked-key and wrong-digest checks denied access as expected. Direct metadata workforce insertion was denied, and the field role could not save a reviewed schedule.
- The task batch rolled back its first insert when the second item was invalid, returned its saved receipt on replay, and rejected changed input under the same request ID.
- Native rate SQL found labor, material and subcontractor quotes, excluded expired/future-effective quotes and rejected unit mismatches. Missing pricing and rate drift rolled back the entire estimate. A successful catalog-linked labor line retained its rate ID. The bundle, revision and edit returned prior receipts on retries. Stale supplied fingerprints were rejected. The linked, priced synthetic proposal preview excluded private wage evidence and produced no final document.
- Reviewed scheduling rejected drift and duplicate overlaps. Two concurrent saves had one winner. A batch containing an existing day left the other date empty. A future day invalidated the entire hours batch. Zero-hour absence, stale revisions, cancelled days and closed periods behaved as expected. A split workday reconciled the agent summary with the portal calculation over independently fetched rows, including 24,000 wage cents. The baseline additionally exercised close-versus-late-write locking.

## Coverage limits and release criteria

**NOT RUN** — hosted identity providers, Supabase/PostgREST networking, customer delivery, production TLS, external clients, browser workflows and paid integrations. Local authenticated-role execution validates PostgreSQL policies with synthetic claims. It does not establish hosted sign-in or the safety of enabling an operation. SQL-level success for bundles and edits does not verify their complete client-to-runtime transport. PGlite coverage supplements the native suite; it cannot establish real role grants or multi-session lock behavior.

The evidence applies to the pinned validation branch. No GitHub Actions run was needed. Fix the pricing-question, transport and schema defects on the owning branch; reconcile the catalog assertion; then rerun the complete local command against the reviewed integration head. Keep pending operations closed until that run is green.
