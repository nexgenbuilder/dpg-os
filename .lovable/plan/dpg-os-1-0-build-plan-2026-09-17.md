# DPG OS 1.0 — Build Plan

Private operating system for DPG Outdoor Living, living inside this same project behind a login at `/os`. The public marketing site stays exactly as it is — no redesign, no DPG University, no LMS.

## How access works

- A simple shared password gate protects `/os` so your client can explore without an account, then real sign-in behind it.
- Individual accounts with email + password. Seeded demo users, one per role, so every workspace can be demonstrated immediately:
  owner/admin, business development, sales rep, project manager, accounting/office, field employee.
- Roles are stored separately from profiles and enforced in the database, not just hidden in the interface.
- Admin can invite, create, activate/deactivate users and change roles.

## Backend

This needs Lovable Cloud (database, logins, file uploads). Enabling it is the first step of Sprint 1.

## Sprints

### Sprint 1 — Foundation
- Enable Cloud, authentication, roles and permissions.
- Full relational database schema for every entity listed in the brief (relationships → leads → opportunities → projects → materials → financials → blog → audit).
- Realistic seed data loaded with the schema: 20 leads, 12 contacts, 6 partner companies, relationships, 10 opportunities, 5 projects, 25 inventory items, allocations, invoices, payments, expenses, tasks, activity, notifications, 4 blog posts. Includes the Smith Residence showcase ($165,000 → +$12,500 change order → $177,500 contract, $90,000 collected, driveway paver shortage) and ABC Custom Homes as a strategic relationship with attributed pipeline.
- DPG OS design system: near-black surfaces, layered panels, thin borders, strong condensed headings, orange reserved for primary actions, active states, warnings, key metrics and AI markers.
- Application shell: persistent left navigation (permission-aware), global search, user/role footer, notifications, mobile bottom navigation.

### Sprint 2 — CRM and relationships
- Leads: full record, multi-scope project types, statuses, table + kanban + saved views, unassigned queue, manual and rule-based assignment, notes, calls, tasks, files, convert to opportunity.
- Contacts and companies: 360° profiles with tabs, activity timelines, attribution rollups.
- Relationship management: tiers, owners, generated opportunities/projects/revenue, and a health view driven by transparent rules (time since last contact, open opportunities, history) — not a black-box score.

### Sprint 3 — Pipeline to project
- Opportunities: kanban, table, forecast and my-pipeline views; multi-scope values that total; stage history; proposal tracking; MARK WON.
- Won → Create Project carrying customer, property, scope, value, rep and relationship attribution forward with no re-entry.
- Projects: statuses, all tabs, structured scope sections per trade, progress, milestones, timeline, activity.

### Sprint 4 — Inventory, materials and financials
- Assemblies and the material calculator: enter square footage, get required / available / allocated / shortage.
- Inventory items, locations and an append-only transaction ledger — balances derive from transactions, never edited silently.
- Allocation states (available / allocated / consumed) and shortage alerts.
- Operational financials: project cost tracking, expenses with receipts, invoices with milestone billing, payments, outstanding balances, projected margin — all computed from stored records.

### Sprint 5 — Work, communications and workspaces
- Unified tasks attachable to any record, with all views.
- Communications timeline: logged calls, messages, internal notes, drafts. Nothing pretends to send until a provider is connected.
- Files throughout, with categories.
- Role-specific workspaces: Command Center for owner/admin, My Day for sales, project workspace for PMs, receivables workspace for accounting, simplified field workspace on mobile.
- Notifications centre and attention-required feeds.

### Sprint 6 — Automations, reporting, admin
- WHEN / IF / WAIT / THEN automation builder with active, paused and draft states plus a run log.
- Reporting dashboards: sales, relationships, projects, inventory, financial, with date filters and export structure.
- Admin portal: users and roles, all configuration lists, integrations (shown disconnected until configured), audit log with before/after values.

### Sprint 7 — Blog CMS
- Posts, categories, tags, media, authors, statuses, scheduling, revisions.
- Rich editor (headings, formatting, links, lists, quotes, images, embeds, callouts, buttons, dividers), featured image, SEO fields, preview.
- Published posts exposed to the public site through a read-only data layer: latest, by slug, by category, by tag, featured, related.

### Sprint 8 — Polish and demo run-through
- Tablet and mobile passes, performance, accessibility, and a full walkthrough of the end-to-end demo flow from website lead to project profitability and relationship attribution.

## Built as structure now, wired later

Per your answer, the AI layer ships as interface and data plumbing in this version: Ask DPG panel, record summaries, lead processing, draft-with-AI and the daily briefing all exist with their storage and confirmation steps, reading from seeded/derived content. Connecting a live AI provider is a later sprint so nothing fabricates intelligence in the meantime.

Also deferred, per the brief: full accounting ledger, payroll, tax, blueprint takeoffs, 3D/AR, autonomous customer messaging, fleet/GPS, procurement marketplace. Visualizations ship as the upload, versioning and approval workflow only.

## Technical notes

- Same TanStack Start project; OS routes live under a protected `/os` subtree with its own shell, separate from the marketing routes.
- Postgres via Lovable Cloud with row-level security on every table, role checks through a security-definer function, and grants per role.
- All money, quantity and status values are persisted and derived server-side; no important number is computed only in a component.
- Inventory mutations always write ledger rows; payments always link to invoices; invoices always link to projects; projects retain opportunity and lead attribution.
- Audit events recorded on stage changes, reassignments, value edits, inventory adjustments, invoice/payment changes, permission changes and publishing.
- Website lead intake and CRM-fed blog rendering on the public site are wired in Sprints 7–8.

## Note on demo content

All seeded people, companies, projects and numbers are realistic fiction for demonstration. Real business data replaces it once you're ready.
