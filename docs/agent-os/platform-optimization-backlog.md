# Post-sprint platform optimization backlog — captured December 3, 2026

User requested completing the current Agent OS sprints first, then a full platform optimization pass. Receipt itemization and project attribution are incorporated into Sprint 8 now; payroll overhaul is deferred.

## Workforce and payroll workspace (not just login users)
- Create, edit, archive employee workforce records; optional link to portal profile, so employees without login can still be tracked. Separate labor classes/estimating rates from actual employee pay rates; restricted payroll access, effective-dated rates and audit history.
- Day/week calendar for individual hours and multi-select crews; batch create scheduled shifts ahead of time, select project/work scope, breaks and planned hours. Prevent conflicting assignments and overlapping shifts. Support split-day work across projects.
- Schedule vs actual time: confirm worked as planned, adjust actual start/end and breaks, mark absence/no work; do not treat scheduled hours as actual or payable. Individual/batch confirmation, approval history and payroll-period review/lock.
- Tie approved worked hours to project, labor class and scope; calculate actual labor cost from approved hours and historical rate snapshots (including separately defined burden/overtime policy). Compare planned vs actual hours, cost to date and remaining awarded labor budget. Avoid double-counting labor already included in expenses; reconcile payroll posting and project cost ledger. Unknown estimates/rates remain unknown.
- UI: easy employee creation, daily/weekly bulk time entry, crew scheduling, timesheet review and project labor reporting. Distinguish scheduled cost, approved actual cost and payroll payment. No automatic payroll disbursement, tax calculation or compliance claims without separate requirements and verification.
- Acceptance: permission and audit tests, duplicate/overlap prevention, concurrent edits, rate changes, split projects, overtime/break/timezone rules, cost reconciliation, mobile and desktop.
## Platform-wide optimization pass
After Agent OS roadmap, audit each existing portal module with real workflows and role-based acceptance: CRM, estimating, materials, construction, receipts, payroll, reports, communications, employee UX. Consolidate pending branches, run full build/typecheck/regression/browser tests, then improve workflows rather than adding isolated duplicate dashboards.

## Dave’s payroll handoff — December 12, 2026

DPG collects timesheets, reviews hours and calculates payroll, then enters the results in QuickBooks. Keep QuickBooks as the final destination. Future integration only. Confirm the edition, payroll product, employee and job identifiers, pay codes, overtime handling and actual import options with Dave. Start with a reviewed pay-period export and reconcile hours and amounts against QuickBooks. Require explicit authorization, duplicate prevention and an audit receipt before any direct sync. Never send estimated employer costs or unconfirmed shifts as wages. No connection, fees, posting or payment authorized in Sprint 1.
