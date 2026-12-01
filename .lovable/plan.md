# Same home screen for everyone, photo tools, and portal SOPs

## 1. One home screen for every team member
Right now only Dave (owner) sees the "Good morning" banner with the photo behind it. Everyone else gets a plain greeting. Silvia counts as admin, not owner, so she gets the plain version too.
- Every team member gets the same photo banner with their own name and greeting, and the same layout: briefing, snapshot, quick actions, Proposal Studio.
- What's inside each section still matches each person's permissions. For example, financial figures stay limited to the people allowed to see them.

## 2. Before/after comparisons (Media Studio)
- Pair two photos from the same project as "before" and "after".
- A draggable slider compares them in Media Studio and on the project page.
- Pairs follow the photos' visibility. Only Website-level photos can appear publicly.

## 3. Photos on estimates and invoices
- "Add photos" on an estimate version and on an invoice. You can pick from Media Studio or upload new photos, which are saved to Media Studio and linked automatically.
- You can add a caption and set the order. Only Client-shareable or Website photos can appear in customer documents. Locked or sent versions keep the photos they had when they were frozen.
- Ask DPG can attach photos to an estimate or invoice, with approval.

## 4. SOP library for the whole portal
- A new "SOPs" section in the menu that every team member can open, plus a link from the tour.
- One detailed guide for each area of the portal: Home, Ask DPG (chat, voice, hands-free, split screen), Proposal Studio (estimates → proposals → awarded), approvals, client review links, customers and sales, projects and timeline, work orders and material lists, Media Studio, team messages, tasks and blockers, Financials and expenses, payroll and timesheets, Document Library and agreement drafting, Reports and exports, and Team & Permissions (Dave and Silvia only).
- Each guide covers its purpose, who can use it, step-by-step instructions, rules (for example, what needs Dave's approval), and common questions.
- Each step has real screenshots taken from the running portal.
- Guides can be searched, and each one can be downloaded as a PDF.
- Screenshots are captured from blank or sample screens so no real customer data appears. A sample sign-in is used only while capturing and is removed afterwards.

## 5. Left as-is
Call summaries, SMS and marketing approval flags are skipped as you asked. Email domain setup stays for the end.

## Technical details
- `os.index.tsx`: extract the hero banner into a shared `HomeHero` and render it above both `OwnerCommandCenter` and `RoleWorkspace`; drop the duplicate greeting from `role-workspaces.tsx`.
- Migration: `media_comparisons` (project_id, before_asset_id, after_asset_id, caption, created_by), plus a link table for media on estimates and invoices (`record_media`: record_type estimate_version|invoice, record_id, asset_id, caption, sort_order). Both get RLS that reuses the existing media visibility helpers and grants. The frozen proposal/version snapshot copies the photo list once a version is locked.
- Proposal/invoice PDF renderers read the linked photos (customer-safe filter).
- SOP content lives in `src/content/sops/*.ts` (structured steps), with screenshots captured by a Playwright script into the `sop-screenshots` storage bucket and referenced by path. Route `/os/sops` and `/os/sops/$slug`, plus a server PDF export reusing the branded PDF helpers.
- Tests: the customer-safe photo filter, frozen-version photo immutability, and before/after pairs requiring the same project.
