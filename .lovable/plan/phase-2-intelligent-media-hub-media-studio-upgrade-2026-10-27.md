# Phase 2 — Intelligent Media Hub (Media Studio upgrade)

## What is missing today
- Media Studio only lists **website (public)** files. Private job-site photos uploaded from a project page never appear there, so there is no single library.
- Uploading is drag-and-drop only: no step to pick a project, proposal, category, tags or visibility.
- No way to change an asset's visibility after upload, or assign/unassign projects in bulk.
- No link between media and **proposals/bids** at all.
- No AI: no auto-description, auto-tags, scene/material detection, or "what is this photo?" questions.
- No search beyond filename; no filters by project, proposal, tag, uploader, visibility or date.
- No bulk actions (select many → tag, assign, change visibility, archive).
- Ask DPG cannot find or attach media.

## What we will build

### 1. One library, three visibility levels
- **Internal** (team only, default for job-site uploads), **Client-shareable** (allowed in proposals and client documents), **Website** (public, usable on the site).
- Visibility badge and switch on every asset; moving to Website asks for confirmation. Assets in use on the website or in a sent proposal cannot be downgraded without a warning listing where they are used.
- Media Studio shows all three, with tabs: All · Internal · Client-shareable · Website · Needs review · Archived.

### 2. Guided upload flow
Drop or pick files (phone camera too) → a short step panel:
1. **Where does it belong?** search and pick a project and/or proposal (optional, multiple).
2. **What is it?** category (Before, Progress, After, Issue, Material, Inspiration, Marketing) and album.
3. **Tags** — chips, with AI suggestions filled in once processing finishes.
4. **Visibility** — defaults to Internal.
Settings apply to the whole batch, editable per file before saving. Uploads continue in the background with a progress queue.

### 3. AI processing (automatic after upload)
- For each image: a plain description, suggested tags (materials, features like pool/pergola/pavers, stage), suggested category, and a quality flag (blurry/dark).
- Results land as **suggestions** marked "AI suggested" — the person accepts or edits; nothing is changed silently. Assets with unaccepted suggestions appear under "Needs review."
- Videos: AI uses the poster frame for the same suggestions.
- Uses workspace AI credits; logged in AI usage like chat.

### 4. Asset drawer and bulk actions
- Drawer: preview, description, tags, category, visibility, linked projects, linked proposals, "used on" list, uploader/date, AI suggestions to accept.
- Multi-select in grid: assign to project/proposal, add/remove tags, change visibility, archive/restore.

### 5. Search and filters
- Search across filename, description and tags; filters for project, proposal, category, tag, visibility, uploader, date, needs review.

### 6. Proposal and project connections
- Project page photos and Media Studio share the same records (already private storage).
- Proposal Studio gets a "Media" panel: attach Client-shareable images for the proposal; only Client-shareable or Website assets can be chosen for customer-facing documents.

### 7. Ask DPG (chat + voice)
- Read tool: "show after photos of the Los Altos pool" returns matching assets.
- Approval-gated tools: tag assets, assign to project/proposal, change visibility (Website change always needs a tap/confirm).

## Out of scope for this phase
- Placing proposal images into the PDF layout (next step after this lands).
- Face/person detection, auto-posting to social media.

## Technical details
- Additive migration: `visibility` gains `internal` / `client` / `public` (map existing `private` → `internal`); new `media_proposal_links` (media_id, estimate_version_id) with team RLS + grants; `media_ai_suggestions` (media_id, description, tags[], category, quality, status pending/accepted/dismissed, model); index on tags (GIN) and a text search column over filename/description/tags.
- Media Studio query drops the `visibility = public` filter; private items use signed URLs (existing pattern in project-photos).
- AI: server function after upload calls Responses API (`openai/gpt-6-astra`, image input via signed URL, strict JSON schema), stores suggestion row, logs `ai_usage_events`; errors 402/403 shown, no retry loop.
- Non-destructive archive and reference-aware downgrade checks reuse existing placement/reference lookups (AGENTS rule).
- Tests: visibility downgrade guard, customer-safe proposal media filter, suggestion accept flow.
