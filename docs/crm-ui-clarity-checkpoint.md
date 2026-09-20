# CRM clarity refresh and Lovable review

September 20, 2026. Continues Ricardo's request to retain black, charcoal, gray, and orange while adopting the clearer structure and controls in the supplied green CRM reference.

## Reviewed baseline

The latest Lovable work is `d679c2119d9ca08be8235f4f8501b2b2a8422eb3` on `main`, following the merge of PR #1. Its version history, comparison, proposal links, branding snapshot migration, generated types, and Sprint 16 plan are preserved. This change belongs in a new PR; PR #1 is already merged.

The review found:

- Proposal rendering always used a fixed logo even when approval branding was saved.
- Version comparisons collapsed different scopes with the same name, displayed a shared commercial class, and treated excluded scopes as included.
- Comparison query failures could leave a permanent loading message.
- The labor screen could display a current rate while new estimate lines used the older class default.

These are corrected in this refresh. The estimate calculation engine, historical locks, revision RPC, and client-facing price whitelist remain the source of truth.

## Implemented experience

| Area | Result |
| --- | --- |
| Shared controls | Bordered, labeled actions with icons; keyboard focus; confirmation dialogs with pending and error states. |
| Tables | Consistent headers and row spacing; records stack with field labels and visible actions on small screens. |
| Home | Existing DPG outdoor-living photograph, charcoal overlay, orange accents, metric icons, and explicit pipeline/project/invoice links. Values still come from existing queries. |
| Materials and vendors | Visible Edit, Archive, and Restore actions; current and archived views; rate updates and retirement; cents retained in unit prices. Catalog tables no longer emphasize stock on hand. |
| Labor management | Search, Edit, Update rate, Archive, and Restore; multiple subcontractor trades preserved; current rate, unit, and burden used consistently for new estimate lines. |
| CRM records | Open and Edit actions on contacts, companies, leads, opportunities, projects, properties, and inventory; descriptive fields have explicit Save/Cancel forms. Contacts and companies have Add actions. |
| Properties | Active/archived filter and reversible archive; explicit links to associated opportunities, projects, and estimates. |
| Tasks | Labeled Complete/Reopen, Edit, and confirmed Delete actions; labeled inputs and visible query/mutation errors. |
| Estimate list | Open estimate and View proposal actions, alongside existing search/status/financial-column controls. |
| Bid workspace | Visible View scope/Hide details and Edit scope buttons; scope edits save explicitly; cost-line and factor actions are labeled; deletion requires confirmation and respects locked versions. |
| Version history | Expandable history with Open version/View proposal buttons, comparison errors/retry, category totals, duplicate scopes retained, and separate class/inclusion information for each version. |
| Proposal branding | Resolved company details and logo URL captured at approval; proposal rendering uses that snapshot. Admin → Company provides labeled branding fields and Save proposal branding. |
| Financials | Invoice, payment, and expense details have View buttons; project contract summary opens its financial details. Financial amounts remain read-only in these dialogs. |

The existing database write policy is queried for editing controls. Server RLS and estimate locks still enforce authorization. Financial inputs, status transitions, balances, and estimate history are excluded from the generic CRM record editor.

Archiving catalogs preserves references, stored rates, and approved snapshots. New rates apply to subsequent selections. Editing an existing line without changing its rate inputs preserves its captured rate metadata.

## Verification

- 53 tests pass across six suites, including 11 PostgreSQL integrity tests executing migrations 0000–0004.
- Added coverage for frozen approval branding, archive/restore with unchanged historical estimate values, current labor-rate selection, repeated scope names, class changes, and proposal logo validation.
- TypeScript and the production build pass.
- Focused lint reports zero errors; ten fast-refresh export warnings remain in existing shared helpers and route exports.
- `git diff --check` passes.

## Remaining acceptance and boundaries

The authenticated browser walkthrough remains open. The session's browser policy blocked the earlier local preview, so desktop/mobile rendering, keyboard interactions, real role accounts, and print/PDF layout are not represented as visually verified.

Before release, use the normal authenticated preview to exercise: material edit → archive → restore; labor rate update → new estimate line; property edit and related records; task edit/complete/delete; scope edit and canceled/confirmed deletion; approved-version locks; duplicate-name comparisons; proposal branding approval/reprint; invoice details; and narrow-screen tables. Confirm migration 0004 is present in the target database. No production migration, customer-record edit, deployment, or merge was performed in this session.

A saved logo is a URL, not a copy of the image bytes. Keep that asset URL immutable for consistent historical output. Versions approved before branding snapshots existed still fall back to current settings. Client names and property addresses retain the pre-existing live-source behavior; this is not a complete immutable document archive.

“View contract details” opens the existing project contract figures and financial records. It does not introduce a signed-contract document repository or e-signature flow. Sprint 17 award/original-budget workflow is not included. Existing Sprint 15 live acceptance remains open; the Lovable roadmap's unchecked acceptance items are not marked complete by local tests.
