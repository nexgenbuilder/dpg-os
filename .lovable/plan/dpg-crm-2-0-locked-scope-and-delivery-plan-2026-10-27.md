# DPG CRM 2.0 — Locked Scope and Delivery Plan

The four capabilities below extend the current DPG OS. Nothing gets rebuilt: the estimating engine, Proposal Studio, Ask DPG, project photos, communications and approvals all stay and become the base for each phase.

## Scope lock

| Order | Capability | Builds on what exists today |
|---|---|---|
| 1 | AI Bid Studio + project knowledge | Proposal Studio tabs, estimate versions and locks, shared calculation engine, Ask DPG draft-scope tools, branded PDFs |
| 2 | Intelligent Media Hub | Private project photos, albums, Media Studio, project links, public/private separation |
| 3 | Vendor Cost Intelligence | Materials catalog, vendors, rate history, estimate cost lines |
| 4 | SOPs and Operational Intelligence | Ask DPG knowledge plumbing, tasks, approvals |
| Ongoing | Voice + Communications | Live voice, push-to-talk, threaded chat, communications with @mentions, unified record timeline |

Out of scope: DPG University/LMS, multi-company, n8n delivery (until an instance exists), external SMS/email until a channel and sending domain are chosen.

## Ground rules for every phase
- AI suggests; people decide. All money math runs through the one shared calculation engine — never AI arithmetic.
- Verified vs. assumed is always visible (measurements, tags, prices).
- Drafting is separate from approving and sending; consequential actions need on-screen approval with an audit record.
- Every AI answer links back to its source (document, message, photo, price record).
- Private client media never mixes with marketing-approved assets.
- Voice and text share the same tools, context and permissions.

## Phase 1 — AI Bid Studio foundation
1. Bid sessions: start from an opportunity or project; a saved, resumable session tied to one estimate draft.
2. Split workspace: conversation on one side, live estimate on the other (totals, selling price, margin update as items change).
3. Guided questions: AI asks only for missing, important information; open questions list in the workspace.
4. Line-item building across materials, labor, equipment, subcontractors, additional costs and pricing — AI proposes, user accepts/edits; each line marked Verified / Estimated / Assumption.
5. Project knowledge: upload plans, PDFs, Word, spreadsheets, images per project; AI reads them and cites page/section for extracted measurements; conflicts flagged, never invented quantities.
6. "Explain this number" and side-by-side scenario/version comparison.
7. Two outputs: internal estimate (costs, suppliers, margin, risk flags) and the existing customer-safe proposal PDF.
8. Carry-over finished here: 15-minute one-time approvals, approval cards in voice, Studio progress stepper.

Success check: run the Los Altos job end-to-end from a project with attached plans to a review-ready proposal.

## Phase 2 — Intelligent Media Hub
1. Phone-first batch upload and camera capture; upload starts immediately, background progress and retry; originals and metadata kept; duplicate detection.
2. AI suggestions per asset: project area, feature/material, stage, before/during/after, work category, issue/progress, tags (videos via sample frames).
3. Batch questions: one answer applies to a group of similar photos; AI skips questions it can already answer.
4. Configurable taxonomy; AI tags and human-confirmed tags shown differently; review status per asset.
5. Search by filters and plain language, saved searches, bulk actions, quick preview.
6. Use media in estimates, proposals, milestones, change orders, before/after compare, and as Bid Studio evidence; "approved for marketing" flag gates website use.

## Phase 3 — Vendor Cost Intelligence
1. Imports: CSV/Excel catalogs, price lists, PDF quotes, invoices, manual entry — with column mapping, preview, validation, duplicate detection and error fixing.
2. Normalized catalog: units, package/pallet coverage, SKUs, attributes so different vendors compare fairly.
3. Price history per record: source document, received/effective/expiry dates, freight, verification status; stale-price flags and "request fresh quote".
4. Bid Studio pulls current verified prices; compare suppliers/products and see impact on cost and margin; package and delivery counts calculated.
5. Projected vs. actual: compare estimate to purchase orders, invoices and job costs; history informs but never silently overrides current verified prices.

## Phase 4 — SOPs and Operational Intelligence
1. SOP library by function, each with owner, version, effective date and review history.
2. SOPs turned into checklists and guided steps; completion tracking and documented exceptions.
3. AI surfaces the right SOP in context (estimating checklist in Bid Studio, tagging rules during upload, proposal checks, handoff requirements).
4. Ask-how-to training answers that point to the current official version and flag outdated guidance.

## Ongoing — Voice + Communications
- Phase 1: push-to-talk and live voice use Bid Studio tools; switch voice to text mid-session without losing context.
- Phase 2: voice "find the photo" and tag confirmation.
- Communications: personal inbox per employee, direct and group threads, project-linked threads, attachments/record links, read status, search by person/project/date/phrase, AI summaries and action items with links to original messages.
- External email/SMS added once DPG picks channels and a sending domain is verified.

## Decision points before each phase
- After Phase 1: review with a real DPG job before starting Media Hub.
- Before Phase 3: a sample vendor price list and one PDF quote from DPG to tune imports.
- Before Phase 4: DPG's existing procedure documents.

## Technical notes
- Next step after approval: write detailed specs and tickets for Phase 1 only, mapped to existing tables, engine and Ask DPG tool registry; additive migrations only.
- Document understanding and image tagging use the built-in AI service with workspace credits; usage tracked in the existing Admin usage view.
