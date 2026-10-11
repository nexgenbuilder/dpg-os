# DPG OS Sprint 1 — Command Centers, CRM, and Team Workspaces

## Goal
Polish the existing DPG OS into a clearer, faster daily operating product without rebuilding it or changing its database, calculations, permissions, stored records, routes, or public website.

## Implementation sequence

### 1. Sales and lead workflow
- Turn the Sales workspace into a prioritized daily queue: overdue follow-ups, new and assigned leads, active opportunities, proposals awaiting response, assigned tasks, and recent activity.
- Upgrade the Leads page with fast text search, practical status/owner/priority/follow-up filters, clearer responsive rows, and direct links to the lead, contact details, and next action already stored in the system.
- Improve Lead detail so load failures are visible and retryable, key contact/property/source/budget/owner/follow-up information is easier to scan, and existing status, assignment, notes, tasks, activity, and communication flows remain intact.
- Improve the Opportunity table and board with search, useful filters, overdue/stale-next-action cues, responsive layouts, and explicit error/retry states while preserving the current stage model and record links.
- Improve Opportunity detail error handling and next-action visibility; retain the existing won-to-estimate/project handoff.

### 2. Owner executive command center
- Reorganize the existing real-data dashboard around: Needs attention, sales pipeline, active projects, financial position, team workload, and recent activity.
- Make overdue tasks, stale proposals, overdue invoices, unassigned leads, and project budget/material concerns actionable links rather than aggregate-only notices.
- Reuse the existing project portfolio and budget calculation helpers for contract, cost, margin, and change-order signals; no new financial formulas.
- Add compact, record-linked project and workload views only where the existing records support them.

### 3. Estimator and accounting workspaces
- Improve estimator discovery by surfacing customer, property, current version/status, proposal availability, and estimating tasks with direct links to Bid Development and proposal views.
- Improve accounting’s daily queue using persisted invoices, payments, expenses, projects, and tasks.
- Keep invoiced, collected, outstanding, overdue, and project financial context visibly distinct; use existing stored values and portfolio helpers only.
- Add proper loading, empty, error, and retry behavior so failed reads cannot appear as legitimate zero activity.

### 4. Project manager and field workspaces
- Build mobile-first project/task/material/change-order queues around assigned work and current operational status.
- For project managers, surface progress, due work, material shortages, approved/open change orders, and authorized budget concerns with direct project links.
- For field staff, show only operational project, task, material, milestone, and activity information returned by their existing access policies; do not render profitability, company financials, or estimating information.
- Preserve the current project command center and all budget, materials, and change-order calculations.

### 5. Shared navigation and usability
- Refine current-page identification, role-relevant grouping, mobile bottom navigation, and the More panel without adding or removing routes.
- Make global search results link to record-detail pages when a matching detail route exists, while retaining role-based destination filtering.
- Standardize page-level loading, retryable errors, empty states, filters, action placement, responsive tables, and form feedback using the existing OS components.
- Replace isolated raw action controls in touched screens with the established OS button/action components and preserve server-enforced permission checks.

## Technical details
- Primary areas: `os.index.tsx`, `role-workspaces.tsx`, `os-shell.tsx`, Leads and Opportunities list/detail routes, Projects list/detail presentation, and shared OS UI/form/action components.
- Data remains in the existing TanStack Query + Lovable Cloud access patterns. No migrations, RPCs, columns, seed data, or infrastructure changes.
- Existing route paths, role visibility, RLS-backed permissions, estimate locks/snapshots, project budgets, and change-order rules remain authoritative.
- Query functions touched in this sprint will check every dependent response and expose retryable failures instead of coercing errors to empty arrays.
- Any requested insight unsupported by current records will be listed as a future data/API requirement rather than fabricated.

## Verification and completion report
- Run focused estimating/project calculation tests plus affected frontend tests, typecheck, lint if configured, and the production build.
- Walk through owner, sales, estimator, accounting, project-manager, and field experiences with authenticated sessions.
- Validate primary CRM and workspace flows at desktop and mobile widths, including search, filters, detail navigation, forms, loading/empty/error states, and role-safe visibility.
- Spot-check the public website and protected CRM/project/estimating/reporting routes for regressions.
- Report modified pages/components, reused services/helpers, verified flows, backend/data gaps, test results, viewport checks, and any unfinished work.
