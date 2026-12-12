# Agent OS release roadmap — December 5, 2026

Scope: external provider-neutral assistants operating the existing DPG portal, not a replacement financial system or an embedded AI chat. First user: Dave. Preserve reviewed extraction and human-only irreversible/external approval boundaries.

## Current evidence
- Staging READY at b8815ec; 16 operations reported deployed. Seed data only.
- PR #17 holds task batch, batch rate discovery, estimate preview and candidate provisional estimate persistence. CI startup failures mean these are not accepted or enabled.
- Production checkpoint documents 35 applied Drizzle entries, pending 0035–0064 at that checkpoint. Reconcile again against live journal before migration; never assume staging equivalence.
- Existing workforce and receipt code already implements bulk scheduling, confirmations, revisions, reports, and receipt allocation candidates. Expose and validate existing workflows, do not rebuild them.
- No measured latency/first-contact acceptance or production release date.

## Release gates (in priority order)
1. Owner pilot: verify isolated test runner, native PostgreSQL transactions/permission tests, approved operation allowlist, staging build, stable URL and actual Dave-authorized Muse bootstrap, discovery, read, internal draft execution, retry and revocation. No production mutations before acceptance.
2. Estimating: complete provisional draft, then resolve selected catalog rate IDs server-side and revalidate current price/unit/burden at save; persist evidence snapshots; review version locking, revisions, approval and proposal generation.
3. Workforce: use current effective workday views and existing atomic APIs for roster, schedule, confirm, revise, and project cost reports; do not treat straight-time estimates as payroll disbursement.
4. Finance: existing receipt intake/line allocation, expenses, invoice/payment reconciliation; avoid duplicating expenses and enforce human authorization for external delivery or money movement.
5. Operational parity: CRM, project and material activity, communications and document workflows; measure against actual portal use cases, not tool count.
6. Sync: permission-bound stable change cursor, deletions/visibility changes, invalidation, bounded replay, event subscriptions and fresh-context checks.
7. Collaboration: durable assignments, status, owner/agent identity, lease/resume, handoff, evidence, idempotency and human review.
8. Release: production migration reconciliation, backup/restore, separate role sessions, security findings, observability, rollback and approved live acceptance. Keep provider extraction costs opt-in.

First useful owner assistant is an earlier milestone than full operational parity. Do not equate registered tools or draft SQL with deployed tested capabilities. No calendar promise; track gates and test evidence.
