# Workforce agent sprint — effective period review

December 5, 2026: staged database catalog inspection confirmed PostgreSQL 17.12, workforce_current_days/current_allocations, schedule_workforce_week, read_workforce_period_snapshot, period closes and expense links, and the owner rehearsal guard. Existence is not native behavior or permission acceptance. No hosted SQL changed.

Candidate read_workforce_period uses the existing latest-effective day view and shared portal report calculation. Requires owner grant plus workforce.read, finance.read and projects.read both in registry and fixed SQL. Date range 1–31 days; 2,000 days and 4 MB source limit, 500 employee/project summaries each; complete totals or fail closed; only exception details capped at 100 with exact count. UTC date basis, cents and minutes, saved rates, no payment or closing. Validate allocations, dates, distinct days and rate bounds. Do not equate review readiness with payroll readiness. No change to reviewed tool allowlist.

Legacy read_payroll_workspace, read_operational_priorities and read_project_context currently use original workforce_days and can ignore subsequent revisions; reconcile those reads against effective views before activating expanded workforce workflows. No change to these existing deployed readers in this candidate.

Acceptance: full app typecheck/build and regression tests; disposable PostgreSQL fixture with owner key, revoked key, incomplete scope, correct view privileges, empty and oversize period, canceled and revised split days, duplicate/invalid data, same portal totals, current date boundary. Verify non-owner denial and no payroll or record writes. Next: preview schedules/conflicts and proposed project allocations using existing scheduling APIs and immutable revision guards; validate before enabling mutations.

Remaining editor/provider cleanup is deferred in separate PR #2. No dependency updates, paid AI calls, database migration, or production promotion included in this commit.
