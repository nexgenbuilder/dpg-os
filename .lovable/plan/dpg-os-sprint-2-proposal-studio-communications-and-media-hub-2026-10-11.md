# DPG OS Sprint 2 — Proposal Studio, Communications, and Media Hub

## Goal
Turn the existing proposal, communications, and media tools into one polished workflow while preserving the estimating engine, version locks, customer-safe proposal model, permissions, public website, and stored records. Lovable will own future integrations; no Codex dependency will be introduced.

## Confirmed implementation boundary
- Approved proposal data is already generated through a customer-safe model that excludes internal costs, vendors, rates, factors, markup, and margins.
- Draft and Internal Review estimate versions are editable; Approved, Sent, Accepted, Rejected, and Superseded versions remain locked. Approval already freezes the branding snapshot.
- Customer-facing scope descriptions, options, alternates, exclusions, allowances, branding, terms, validity, customer, and property data already persist. Separate project vision, timeline assumptions, payment milestones, warranty text, document-template selection, proposal cover assets, and delivery records do not currently persist.
- Communications support logged calls, email, SMS, notes, and meetings linked by contact or related record. No outbound email provider, PDF service, attachment record, or delivery-status service is connected.
- Media supports images/videos, website placements, blog URL references, archives, and public delivery. It has no project, proposal, tag, privacy, folder, or multi-use association records. The current archive action checks only website placements and removes the stored file, which is unsafe for reused content.

## Implementation sequence

### 1. Premium Proposal Studio
- Rework `/os/proposal/$versionId` into a responsive studio with a clear header, related estimate/customer/property/version/status context, version navigation, and truthful status-aware actions.
- On desktop, use a two-pane editor and live customer preview. On mobile and tablet, use an Edit / Preview switch with persistent access to the primary actions.
- Build a section navigator for Cover, Scope, Options & Alternates, Materials & Design Details, Timeline, Payment & Terms, Exclusions & Allowances, and Acceptance.
- Allow supported editing only for customer-facing scope descriptions on editable versions and for owner-managed current branding/terms. Save through existing permission and lock rules, refresh the live preview after confirmed writes, and show unsaved/saving/saved/error states.
- Keep price, quantity, commercial classification, option selection, and all internal estimate inputs under Bid Development; provide direct links rather than duplicating or bypassing estimating controls.
- Render existing scopes, selected options, alternates, exclusions, allowances, validity, payment terms, conditions, and signature area through the existing customer-safe proposal builder.
- Add polished document styling and print pagination while retaining browser Print / Save as PDF for approved, sent, and accepted versions.
- Present Essential, Detailed Construction, and Luxury Presentation as clearly labeled future document styles with unavailable states; do not imply they are saved or generated without persistence and rendering support.
- Show integration-requirement panels for unsupported project vision, cover asset, timeline assumptions, structured payment milestones, warranty, customer acceptance, private PDF generation, and delivery history rather than inventing content.

### 2. Version and proposal workflow
- Keep version history and comparison authoritative in Bid Development, and add proposal-page navigation among versions that are actually eligible for proposal viewing.
- Make the sequence explicit: edit eligible estimate content, review missing customer-facing information, approve through the existing workflow, preview, print, prepare email, and create a follow-up task.
- Preserve frozen branding for approved historical versions and current branding only for versions that have not captured a snapshot.
- Keep revision creation in the existing estimate workflow and link to it from locked proposal views.

### 3. Email composer and Communications Center
- Create a reusable proposal email composer opened from the Proposal Studio and Communications page.
- Prefill the linked contact email when valid; include optional CC, configured sender identity when available, subject, editable message, approved version summary, template selection, and a review step.
- Provide professional templates for initial proposal, revised proposal, proposal follow-up, appointment confirmation, project update, payment reminder, and introduction.
- Keep Send disabled with a concise provider-not-connected explanation. Do not claim an attachment, delivery, success, or failure without a real provider response.
- Support saving/logging the reviewed draft against the real contact and opportunity using existing communications fields; clearly label it as logged/draft activity, not sent email.
- Upgrade Communications into a searchable workspace with type, direction, status, and date filters; responsive history rows; related contact/record links; full-message inspection; loading/error/retry states; and the existing manual logging workflow.
- Correct new communication logging so selected real contact/lead/opportunity/project relationships populate existing `contact_id`, `related_type`, `related_id`, and `related_label` fields instead of relying on a label alone.
- Reuse the current linked timelines on contact and opportunity pages; add direct entry points into the composer where the relationship is already supported.
- Add follow-up task creation only through the existing task fields and permissions, linked to the relevant opportunity/contact when available.

### 4. Project-ready Media Studio
- Redesign Website Media into a professional Media Studio with All Assets, Projects, Website Media, Blog & Content, Proposal Assets, Recent, and Archived views.
- Build responsive thumbnail/list modes, search, type filtering, image/video preview, upload date, size, alt text, and a detail drawer. Permit editing only fields that already persist.
- Add multi-file selection and drag-and-drop using the existing upload service, with per-file queued/uploading/success/failure states, validation, retries, and removal of not-yet-started items. Never show completion before storage and database writes succeed.
- Harden uploads so a failed final database update cleans up the incomplete record and stored object rather than leaving a broken `pending` asset.
- Upgrade the reusable media picker with search, type filtering, preview, and a larger result set while retaining one shared asset rather than uploading duplicates.
- Preserve website placement controls and blog image/video picking.
- Add project and proposal collection shells that list real projects/proposals and explain that association is pending when no persisted relation exists. Do not create synthetic public placements or imply that private job-site media is protected.

### 5. Safe asset lifecycle
- Replace destructive deletion with non-destructive archive/restore; do not remove the underlying stored object from the browser workflow.
- Before archiving, check current website placements, blog featured/social/body usage, current branding, and frozen proposal-branding snapshots. Block archival when a known reference exists and show where the asset is used.
- Show truthful usage references for the associations that can be verified today. Project/proposal/tag/privacy references remain unavailable until dedicated associations and private delivery exist.
- Keep all current media treated as public-capable because it is served by the existing public media route. Explicitly warn users not to upload private customer job-site photography until authenticated private delivery and visibility controls are implemented.

## Lovable backend contracts still required
- **Proposal documents:** immutable document-version record, selected template/style, cover asset, project vision, timeline assumptions, structured payment schedule totaling 100%, approved warranty/acceptance content, private generated PDF URL, generation status, and audit metadata.
- **Email delivery:** authenticated send operation accepting proposal version, recipients, subject/body, and generated document reference; response with provider message ID, status, sent time, and actionable error. Delivery events must update a durable delivery history.
- **Media associations:** reusable asset-to-project/proposal/blog/website relationships with purpose/category, ordering, caption, visibility, and marketing approval; reference-aware archival; private-by-default project assets; authenticated delivery for private files.
- These contracts will be documented in the completion report but not simulated with browser-only success states or new migrations in this sprint.

## Technical constraints
- No migrations, new columns/RPCs, provider credentials, calculation changes, lock changes, authorization changes, or competing business logic.
- Continue using TanStack Query, existing generated clients, current OS components/tokens, and semantic theme colors.
- Use existing design-system buttons and dialogs for all actions. Add small focused studio/composer/media components rather than expanding route files into monoliths.
- Customer preview receives only `Proposal`; internal estimate detail never crosses into customer-facing components.

## Verification and completion report
- Add focused tests for proposal data boundaries, status-aware editor permissions, archive reference detection, upload cleanup, communication relationship payloads, and composer send-disabled behavior.
- Run estimating/proposal regression tests, affected tests, typecheck, lint, and production build.
- Walk through proposal editing/preview/print, version navigation, communication logging/composer, media upload/detail/archive protection, website placements, and blog media selection.
- Validate desktop, tablet, and mobile layouts, including the mobile Edit / Preview switch, composer keyboard usability, responsive communication history, media grid/list, and touch upload controls.
- Spot-check CRM, projects, estimating, blog, public Journal, and public website media for regressions.
- Report changed screens/components, preserved behavior, verified real functionality, connected services, required Lovable contracts, viewport checks, tests/build/lint, limitations, and remaining work.