# DPG CRM 1.0 — Estimating & Bid Development Evolution

Evolving the existing DPG OS into the purpose-built operating system described in your specification. Nothing is rebuilt from scratch: the existing CRM, projects, blog, media, appearance and website stay in place and get extended.

## Audit result (what already exists vs. what the spec needs)

Already built and reusable:
- Companies, contacts, relationships, leads, opportunities (with stages), projects, project scopes, tasks, activities, communications, notifications, files, audit events, change orders (basic), invoices/payments/expenses, blog CMS, media library, website appearance, roles and permissions.

Missing, and the heart of the specification:
- Properties as their own records
- Materials catalog with classes, units, vendors and vendor rates
- Labor Management (classes, rates, project labor planning, actuals)
- Subcontractors (separate from vendors), subcontracted and hybrid scopes
- Factors engine
- Estimates, immutable estimate versions, scope builder, cost components
- Selling price / profit / margin / markup and target economics
- Branded PDF generation
- Award Project workflow and Original Budget immutability
- Full change order financial model, historical intelligence

Conflicts to resolve:
- The current Inventory module is warehouse-style. The spec says materials should be project-need-driven. Plan: refactor it into Materials Management (classes, materials, vendors, rates), keeping on-hand quantity as a secondary optional field rather than the organizing idea. No data is deleted.
- `change_orders` today only holds a single amount. It gets extended with cost lines, customer price, margin and schedule impact.

## Full phased roadmap

Numbered as sprints so you can decide how far to go and when to stop.

- Sprint 13 — Data foundation part 1: properties, material classes, units, materials, vendors, vendor rates, cost categories, factors, configurable option lists (company types, stages, project types, relationship types).
- Sprint 14 — Data foundation part 2: Labor Management (classes, rates, costing methods), subcontractors (trades, licenses, insurance, COI, rates), estimates + immutable estimate versions + estimate scopes and cost component tables.
- Sprint 15 — Bid Development workspace: expandable scopes, material/labor/equipment/subcontract/factor lines, live financial panel, target economics comparison, full calculation transparency and drill-down.
- Sprint 16 — Estimate version control and proposal engine: revisions, approval flow, branded PDF proposal with no internal cost leakage, document storage and branding settings in Admin.
- Sprint 17 — Award Project: accepted estimate becomes the project, Original Budget created and locked, materials/labor/subcontract/factor plans transferred, links back to opportunity and estimate preserved.
- Sprint 18 — Project Command Center: overview, scope, budget, materials, labor, subcontractors, schedule, documents, tasks, activity, with Original vs Current vs Committed vs Actual vs Forecast separation.
- Sprint 19 — Change orders: full cost model, approval workflow, current-value updates with baselines untouched, branded change order PDF.
- Sprint 20 — Documents and reporting: project handoff PDF, subcontractor scope package, internal project financial report, all DPG branded.
- Sprint 21 — Dashboards and workspaces: command center, executive, sales, estimator, PM workspaces, attention-required signals, financial health visualization.
- Sprint 22 — Historical intelligence: completed project snapshots, cost-per-unit aggregates, vendor and subcontractor history, estimating comparison surfaces. Global search across all record types.

We start with Sprints 13–15 (foundation + bid development), then review before continuing.

## What gets built first (Sprints 13–15)

### Sprint 13 — Data foundation part 1
- Properties as first-class records with address, owner, primary contact, notes, images, documents, and full opportunity/project history. Opportunities and projects link to a property instead of only carrying an address string.
- Material classes (admin-configurable), measurement units (admin-configurable), material records with manufacturer, default unit, preferred vendor, default cost, default waste factor.
- Vendors with terms, lead times, materials supplied, preferred status. Vendor material rates with effective/expiration dates; old rates are preserved, never overwritten.
- Factors engine: name, type (percentage / flat / unit-based), applies-to target, additive or compound behavior, default enabled.
- Cost categories for equipment, rentals, permits, disposal, delivery, transportation, engineering, design and custom.
- Admin screens for every configurable list.

### Sprint 14 — Data foundation part 2
- Labor Management module: labor classes with costing methods (hourly, daily, weekly, per sq ft, per linear ft, per unit, flat, custom), default rates, burden factors, and historical rate preservation.
- Subcontractors: trades, service area, license, insurance, workers' comp, COI expiry tracking, rates, documents, historical quotes and projects.
- Estimate architecture: estimates belong to opportunities; versions are immutable clones with status (Draft, Internal Review, Approved for Proposal, Sent, Superseded, Accepted, Rejected); scopes belong to versions; material, labor, equipment, subcontract and factor lines belong to scopes.
- Every cost line snapshots its unit cost, vendor, rate and calculation inputs, so later global rate changes never alter historical estimates.
- Every cost line carries an execution/responsibility field (DPG, Subcontractor, Customer, Other) so hybrid scopes and double-counting protection work correctly.

### Sprint 15 — Bid Development workspace
- Dedicated workspace with opportunity/client/property/version/status header.
- Expandable scopes, each with details, materials, labor, equipment, subcontracting, factors and additional costs; self-perform, subcontract or hybrid execution method.
- Persistent live financial panel: materials, labor, equipment, subcontractors, other, projected cost, selling price, projected profit, margin, markup, target comparison.
- Target economics stored as configurable company benchmarks (33.3 / 33.3 / 33.3 defaults) shown as Target / Current / Variance, with other direct costs shown separately rather than forced into the framework.
- Every total is clickable and drills down to the lines producing it, showing the factor math openly.
- Acceptance test data: a Los Altos outdoor living project around $200k, seeded so you can walk the workflow immediately.

## Technical notes

- Additive migrations only; no existing table or column is dropped. Existing production data is preserved. New tables get GRANTs plus RLS scoped through the existing `has_role` / `can_write` helpers, extended with `estimator` role handling.
- Financial calculations live in a shared deterministic calculation module used by both the estimate workspace and the project budget, so estimate and project math can never diverge.
- Immutability enforced at the database level: triggers block updates to superseded estimate versions and to original-budget rows, rather than relying on UI discipline alone.
- PDF generation runs through a branded document layer reading company branding from Admin settings, with a customer-safe field whitelist so internal cost data cannot leak into customer documents.
- Branding text (license number, terms, payment terms) ships as clearly marked placeholders you edit in Admin.
- The OS visual language, roles, and navigation stay as they are; new modules slot into the existing sidebar groups.
