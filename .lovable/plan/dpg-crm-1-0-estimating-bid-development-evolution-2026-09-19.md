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
- Factors engine, allowances, proposal options and alternates
- Estimates, versioned estimates with status-based locking, scope builder, cost components
- Selling price / profit / margin / markup and target economics
- Branded PDF generation
- Award Project workflow and Original Budget immutability
- Full change order financial model, historical intelligence

Conflicts to resolve:
- The current Inventory module is warehouse-style. It gets refactored into Materials Management organized around project requirements, vendors, rates and estimating. Existing inventory records are mapped into the new material records; on-hand and location stay as secondary optional fields. No data is deleted.
- `change_orders` today only holds a single amount. It gets extended with cost lines, customer price, margin and schedule impact.

## Full phased roadmap

- Sprint 13 — Data foundation part 1: properties, material classes, units, materials, vendors, vendor rates, cost categories, factors, configurable option lists.
- Sprint 14 — Data foundation part 2: Labor Management, subcontractors, estimates, estimate versions, scopes and cost component tables.
- Sprint 15 — Bid Development workspace, shared calculation engine, target economics, Los Altos acceptance test. **Checkpoint — stop and review.**
- Sprint 16 — Estimate version control and branded proposal engine.
- Sprint 17 — Award Project and Original Budget.
- Sprint 18 — Project Command Center.
- Sprint 19 — Change orders.
- Sprint 20 — Documents and reporting PDFs.
- Sprint 21 — Dashboards and role workspaces.
- Sprint 22 — Historical intelligence and global search.

## Architectural rules adopted before any migration

**Version mutability by status.** Draft is editable. Internal Review is editable with an audit trail on every change. Approved for Proposal, Sent, Superseded and Rejected are locked. Accepted is permanently locked. Creating a revision from a locked version clones it into a new Draft and preserves the source. Database triggers enforce locking based on version status, not blanket immutability.

**Execution method and cost responsibility are separate fields.** Scope execution method is Self Perform, Subcontract or Hybrid — how the scope is delivered. Each cost line separately carries responsibility: DPG, Subcontractor, Customer or Other — who bears the cost. A hybrid scope can freely mix them.

**Operational quantity survives regardless of responsibility.** A subcontractor-supplied 800 sq ft of tile is still recorded as an 800 sq ft project requirement. Responsibility only decides whether the line enters DPG direct cost, never whether the requirement exists. Quantity rollups and cost rollups are computed separately.

**Scope commercial classification.** Every scope is Base, Optional, Alternate or Excluded. Bid Development reports Base Contract Price separately from optional and alternate pricing, and supports include/exclude proposal scenarios without deleting scopes. The data model anticipates future customer selection of options.

**Allowances are a first-class cost line type.** An allowance belongs to a scope, has a description and amount, enters calculations as a cost without requiring invented material quantities, transfers into the awarded project, preserves its original amount, and later supports comparison against selected/actual cost.

**Snapshotting.** Every cost line stores its unit cost, vendor, rate, quantity and calculation inputs at the time of entry. Later global rate changes never alter historical estimates unless the estimator explicitly refreshes.

**One deterministic calculation engine.** A standalone, independently testable module owns every financial formula — factor application, direct cost, responsibility filtering, selling price, profit, margin, markup, target variance. Bid Development, estimate summaries, proposal pricing, project budgets, change orders and financial reporting all call it. No financial formula is duplicated inside a UI component. It ships with unit tests.

## Sprint detail

### Sprint 13 — Data foundation part 1
- Properties as first-class records: address, owner, primary contact, notes, images, documents, associated opportunities and projects. Opportunities and projects link to a property rather than only carrying an address string.
- Material classes and measurement units, both admin-configurable.
- Material records: class, manufacturer, default unit, preferred vendor, default cost, default waste factor, SKU, active flag. Existing inventory items are mapped in.
- Vendors with terms, lead times, categories, preferred status. Vendor material rates with effective and expiration dates; superseded rates are retained.
- Factors engine: type (percentage / flat / unit-based), applies-to target, additive or compound behavior, default enabled.
- Cost categories for equipment, rentals, permits, disposal, delivery, transportation, engineering, design and custom.
- Admin screens for every configurable list, plus target economics settings.

### Sprint 14 — Data foundation part 2
- Labor Management: labor classes with costing methods (hourly, daily, weekly, per sq ft, per linear ft, per unit, flat, custom), default rates, burden factors, historical rate preservation.
- Subcontractors as their own record type: trades, service area, license, insurance, workers' comp, COI expiry, rates, documents, historical quotes and projects.
- Estimates belong to opportunities; versions carry status, selling price, cost, profit, margin, revision reason and source version.
- Estimate scopes with execution method and commercial classification; cost lines for materials, labor, equipment/other costs, subcontracts, allowances and factors, each with responsibility and snapshot fields.
- Status-based locking triggers and financial audit trail entries.

### Sprint 15 — Bid Development workspace
- Workspace header: opportunity, client, property, version, status.
- Expandable scopes containing details, materials, labor, equipment, subcontracting, allowances, factors and additional costs.
- Persistent live financial panel: materials, labor, equipment, subcontractors, allowances, other, projected cost, selling price, profit, margin, markup, plus Base vs Optional vs Alternate totals.
- Target economics shown as Target / Current / Variance, with other direct costs listed separately rather than forced into the 33/33/33 framework.
- Every total drills down to the lines producing it, and factor math is shown openly.
- Seeded Los Altos outdoor living project around $200k, then stress tested: quantity changes, self-perform to subcontract switch, a hybrid scope, vendor rate changes, waste, stacked factors, an allowance, an alternate toggle, labor changes and an estimate revision — verifying every dollar and that the prior version is untouched.

### Checkpoint at end of Sprint 15
I will stop before Sprint 16 and deliver: migration summary, schema summary, new and modified routes, calculation engine summary, a Bid Development walkthrough with screenshots, Los Altos test results, known limitations, test results, and confirmation that existing CRM, project and CMS functionality still works.

## Technical notes

- Additive migrations only; no table or column is dropped and existing data is preserved. New tables get GRANTs plus RLS through the existing role helpers, extended with an estimator role.
- Locking and baseline protection are enforced by database triggers, not UI discipline alone.
- Branding text (license number, terms, payment terms) ships as clearly marked placeholders you edit in Admin.
- The OS visual language, roles and navigation stay as they are; new modules slot into the existing sidebar groups.
