# DPG Agent OS — Sprint 01: Provider-independent operation core

Scope: DPG Outdoor Living only. No integration with the separate production studio.
This is a development branch; do not merge or expose network routes until validation.

## Increment 1
- Move 26 existing operations to `src/lib/agent-core/operations.server.ts`.
- Preserve current schemas, queries, calculations and approval checks.
- Add typed operation definitions, a capability inventory and validated internal read invocation.
- Keep Ask DPG chat and voice working via the existing AI SDK adapter and re-exports.
- Add regression tests for operation counts, validation, write gating and SDK parity.

## Remaining Sprint 01 work
- Run full typecheck, tests and build in a dependency-installed environment.
- Compare outputs and errors of existing operations using fixtures.
- Define versioned result/error envelopes and per-tool risk, module and scope metadata.
- Resolve incomplete financial aggregations before external reporting.
- Establish durable execution logging and record-level authorization requirements.
- Preserve all 11 write approval gates; no new external write entry point.

## Sprint 02/03 deployment blockers
- Authenticated agent connection identity, scopes, revocation and RLS mapping.
- Immutable approval arguments, human-only approval authorization, atomic execution/replay protection.
- Review existing approval-table grants, policies and privileged RPCs; no service-role bypass.
- Transport-specific authentication and real provider compatibility tests.
- Staging deployment and synthetic-data smoke tests.
- Dave authorizes his own connection and permitted workflows before any live data access.

No migrations, provider subscriptions, live data access or deployments are part of this increment.

## Increment 2
- All 26 operations now have proposed scope/risk/module metadata.
- Internal scoped read executor returns a versioned envelope, blocks writes, validates inputs, and requires an injected audit sink. Completion means invocation returned, not necessarily the business objective succeeded (inspect result).
- Counted pagination and fail-closed errors for executive snapshot and project financial reports. Project forecast uses shared budget engine; draft/void invoices excluded. Detail lists may be explicitly truncated without truncating totals. Queries are not a transactionally consistent snapshot; RLS-visible data only.
- New regression tests cover scope denial, inherited names, audit failures and pagination.
- Still pending: dependency-installed tests/build/typecheck, real authorization and persistent audit sink, RLS review, remaining report tools, atomic approval execution, integration/provider testing. Do not expose this internal executor to external requests yet.
