# DPG Website Roadmap

- [x] Sprint 1: Brand system and flagship homepage
- [x] Sprint 2: Core site journeys
- [x] Sprint 3: Service landing pages
- [x] Sprint 4: Portfolio case studies and content depth (Blackhawk, Danville, Lafayette — challenge, design, build, result, blueprint/rendering/construction stage viewer)
- [x] Sprint 5: Final polish, verification, and handoff readiness
- [x] Homepage trust proof: founder portrait, client reviews, dated awards timeline, and credentials

Note: DPG University has been removed from scope at client request.

# DPG OS 1.0 Roadmap

- [x] Sprint 1: Foundation — backend, roles, schema, seed data, OS design system and shell
- [x] Sprint 2: CRM and relationships
- [x] Sprint 3: Pipeline to project
- [x] Sprint 4: Original materials/financials implementation (standalone warehouse UI superseded by project materials)
- [x] Sprint 5: Tasks, communications, notifications, role workspaces
- [x] Sprint 6: Reporting and admin portal (automations removed from scope)
- [x] Sprint 7: Blog CMS and website connection (public journal at /journal)
- [x] Sprint 8: Polish and full demo run-through
- [x] Sprint 9: Managed media library and website image placement controls
- [x] Sprint 10: Blog image and video uploads, picker, embeds and public rendering
- [x] Sprint 11: Private Dark / White website presentation control
- [x] Sprint 12: Synthetic lawns, DPG Journal rename, motion and homepage introduction

## Estimating checkpoint

Sprints 13–15 have source implementations. The September 19 checkpoint repairs calculation reconciliation, persisted scope selections and estimate-history protection. See [Sprint 15 checkpoint](docs/sprint-15-checkpoint.md) for the migration, test results, walkthrough and remaining acceptance work.

- [ ] Sprint 15 acceptance gate: apply the repair migration, verify the deployed workflow and existing CRM/Project/CMS, and capture screenshots before advancing the roadmap.
- [ ] Sprint 16: Estimate version history and comparison in the bid workspace; branded proposal document with frozen branding snapshot, DPG logo, and proposal entry points. Stop before Sprint 17 for review.

## CRM UI simplification

Ricardo requested a simpler, easier-to-understand CRM on September 20. This is a standing direction for subsequent CRM work. See [UI direction](docs/crm-ui-direction.md) for the first implementation, design rules, and next workflow passes.

- [x] Draft implementation: simplify shared navigation, owner home, estimator home, estimate discovery, and shared controls.
- [ ] Review the authenticated desktop/mobile experience with realistic data and role accounts before release.
- [ ] Simplify individual lead, opportunity, estimate-detail, and project workflows using the same direction.

## DPG OS commercial product — Sprint 1

- [x] Improve sales lead and opportunity workflows with search, prioritization, and reliable errors.
- [x] Upgrade owner, estimator, accounting, project-manager, and field command centers.
- [x] Improve role-aware navigation, record search, responsive layouts, and shared states.
- [x] Verify owner/CRM primary workflows on mobile and desktop without backend changes.
- [ ] Verify every non-owner workspace with separate authenticated role sessions; preview session injection prevented account switching in automated checks.

## DPG OS commercial product — Sprint 2

- [x] Build the customer-safe Proposal Studio and version workflow.
- [x] Upgrade proposal email composition and Communications history.
- [x] Build the Media Studio, safer uploads, reusable picker, and non-destructive archive.
- [x] Verify proposal, communications, media, blog, CRM, and public-site flows across viewports.

## Project materials continuation — September 21

PR #2 is merged and R requested continued work centered on each project's materials, allocation and value. The original live acceptance gates remain open. See [Project materials checkpoint](docs/project-materials-checkpoint.md) for the source changes, migration order and remaining work.

- [x] Draft source: remove standalone Inventory screens, stock metrics/reports and warehouse calculator; preserve old bookmarks and historical records.
- [x] Draft source: accepted-estimate award, immutable original budget and project material plan; explicit material actions, per-project values and completion/reopen controls.
- [x] Draft source: review and reconcile an existing project's materials before attaching its accepted budget; preserve earlier progress, rates and notes in history.
- [ ] Apply migrations 0005, 0006 and 0007 and verify the authenticated desktop/mobile workflow with realistic data, multiple sessions and role accounts.
- [x] Draft source: change-order drafts, customer-approval review, signed price/cost adjustments, immutable history and consistent current-budget totals. See [Change-order checkpoint](docs/project-change-orders-checkpoint.md).
- [ ] Continue labor/subcontractor actuals, detailed change-order cost/material lines, and document/contract workflows.

## Engineering Sprint 1 (proposals/PDF/email)
- [x] Server-generated branded PDF (Luxury), private storage, download history
- [x] Ask DPG: check proposals + generate PDF with approval
- [ ] Email delivery — blocked: sender domain not set up
- [ ] Company license/contact/terms/payment schedule — waiting on Dave
- [ ] Essential/Detailed templates, photos, Studio wizard, unified timeline, role-denial tests, lifecycle run, tenant doc

## Sprint 2 (DPG Intelligence)
- [x] Proposal Studio in menu + index; Ask DPG portal styling; usage log + Admin card
- [x] Review/change draft estimate tools with approval and lock checks
- [ ] Expiring pending-action table, voice approval cards, company knowledge docs, usage caps
- [ ] Studio step strip, unified timeline, role-denial tests, full lifecycle run
- [ ] Email delivery — blocked: sender domain

## Sprint 3 (connected studio) — open
- [x] Proposal Studio, Approvals, Media Studio in menu for all roles; home quick actions + Studio/Approvals cards; Studio stage tabs
- [x] @mentions in communications (+ "Mentions me" filter); [x] History timeline on projects and customers
- [x] Media categories, tags, project links (archive already non-destructive); [x] private project photos + albums (project Photos tab)
- [ ] Event outbox + signed n8n delivery/callbacks + templates (blocked live: no n8n instance yet)
- [x] Automation Center (library, on/off, n8n address, voice switch); [ ] event delivery to n8n — waits on n8n account

# DPG CRM 2.0 Roadmap

- [x] Scope locked (Bid Studio → Media Hub → Vendor Cost Intelligence → SOPs; Voice + Communications ongoing)
- [x] Phase 1 spec and tickets: [Bid Studio spec](docs/crm-2.0/phase-1-bid-studio-spec.md)
- [x] BS-8a one-time 15-minute approvals in Ask DPG chat (Approve now actually runs the action)
- [x] BS-8b voice approval cards (voice proposes, on-screen Approve runs once)
- [x] BS-8c Proposal Studio progress stepper — saved-record Discovery → Scope → Pricing → Review → Proposal tracker on bid and proposal pages; verified Los Altos navigation/reload at desktop and mobile, with no record or financial-rule changes.
- [x] BS-1 saved bid sessions — atomic draft/conversation linking; entry points on estimate, opportunity, project and Studio; real chat/reload/pause/resume verified as Dave on desktop/mobile; transcript ownership and lock boundaries covered by tests. Clearly labeled DEMO verification bid retained.
- [ ] Phase 2 Intelligent Media Hub — core done (visibility, guided upload, AI tagging, bulk, search, proposal media, Ask DPG media tools); proposal images in PDF done; video AI suggestions from cover frame done
- [x] Phase 3 demo vendor price lists seeded (3 DEMO vendors, history + expired quotes)
- [ ] Phase 3 Vendor Cost Intelligence imports (ready for real vendor files)
- [ ] Voice + Communications slice in every phase
- [ ] Phase 4 SOPs — postponed
- [x] Ask DPG can create customers (with duplicate check), opportunities, bids, notes and status changes — all approval-gated, chat and voice.
- [x] Hands-free can be turned on by voice ("turn on hands-free" + "yes") and off by voice.
- [x] BS-2 split workspace — built + browser-checked as Dave (DEMO bid): docked chat on wide screens, Estimate/Conversation tabs on phones, "Recent AI changes" + changed-scope markers with before → after.
- [x] Approval cards show before → after, reason and basis (chat and voice) — built, automated tests pass, browser-checked.
- [x] BS-4 (partial) line basis Verified/Estimated/Assumption/Unknown with source rule — built + tests; Ask DPG now proposes cost lines from saved vendor rates (built, tested, browser-checked).
- [x] Version comparison line-level diff + "Start a draft from this version" — built, tests pass; live click-through not yet done.
- [x] Customer creation reports partial success when the lead fails — built + test.
- [x] Approved cards stay approved after reload (append-only message versions) — built + test + browser-checked.
- [x] BS-3 open questions — built, team list + Ask DPG can raise (approval) and read them; browser-checked on phone
- [x] BS-5 private project documents (upload, paste, AI reading of PDFs/photos, Ask DPG search with citations) — built; text path browser-checked, PDF reading not yet live-tested
- [x] BS-6 what-if pricing (panel + Ask DPG, shared engine, never saved); explain = existing Show math — built, tested, browser-checked
- [x] BS-7 internal estimate PDF (estimators only, watermarked, not stored, separate from proposals) — built, tested, downloaded
- [ ] Live acceptance: real DPG job end-to-end (voice scope change, compare, proposal, resume on another device) — waits on Dave/Catalina
- [x] Project-event contract foundation (blueprint step 02) — unified Timeline (History + Roadmap) on projects, projected read-only from existing records via `src/lib/events` (communications, tasks, activities, audit, AI actions, estimate versions, proposals, media, change orders, materials, milestones); permissions stay on the underlying tables, no duplicate history store. Filters by module, person and date. Ask DPG `project_history` "catch me up" tool reads the same source. Browser-checked as Dave (Alvarez PR-2603): History events, Roadmap sections, Ask DPG summary matched the timeline. Old History/Activity tabs replaced by the unified Timeline tab.
- [ ] Project Timeline live acceptance on a real job; extend the same contract to customer records. Communications hub next (direct/group messages, unread, AI drafts), then personal assistants (briefings first).
- [x] Sprint G — Team Messaging Hub: DMs, groups, one team thread per project/opportunity/bid, replies, reactions, mentions → notifications, private attachments, edit/remove (history kept), pins, decisions linked to records and shown on the timeline, unread/seen, search, notification settings, Ask DPG read-only search. Built + automated tests + browser-checked with two demo users (desktop and phone). Live acceptance with the real team still open.
- [ ] Sprint H — voice and AI messaging: (done: dictated team messages, Ask DPG drafted team messages with approval + sent/failed log) (done: message → follow-up task) remaining: call summaries with consent. External email/SMS blocked on a sender domain and SMS provider.
- [x] Sprint I — personal assistants (controlled): role-aware daily briefings, "since your last visit" catch-up.
- [ ] Sprint B — Media upload reliability: (done: automatic 3x retry, Try again button, duplicate detection by file fingerprint with Upload anyway) done: metadata edit history (filename, description, tags, visibility, category, archive) recorded automatically and shown in asset details; remaining: live phone batch test.
- [ ] Sprint A — Bid Studio hardening: (done: Ask DPG compare_versions in plain language with customer-safe price change; open-question approvals now refuse versions locked since the suggestion) remaining: live real-job run on desktop + phone with Dave.
- [x] Sprint J — assistant team workflows: drafted coworker messages, handoff tasks to teammates, suggested owners (role fit + workload), personal action log.
- [ ] Sprint C — Media intelligence: (done: plain-language media search in Media Studio + Ask DPG — type, visibility, category, time and synonyms) remaining: page-referenced document findings with confidence, sampled video frames, estimate links, before/after comparisons, approved marketing assets.
