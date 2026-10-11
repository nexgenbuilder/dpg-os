# DPG OS Sprint 3: Connected Studio, Approvals, Media, Communications and Automations

## Decisions you made
- n8n isn't set up yet. We build the full connection and the workflow templates now. Everything shows "Not connected" until you link an n8n instance.
- Estimates move into Proposal Studio. It becomes one Studio with stage tabs. Old Estimates links redirect into it.
- Every role can see Proposal Studio. Only owner/admin, estimators and sales can edit, approve or generate PDFs. Internal costs stay hidden from roles that aren't allowed to see them today.
- This is for DPG only. Multi-company work is out of scope and will be noted as not planned.

## 1. Home screen for every role
- Every role gets the same layout and design quality as the admin home: a compact header, a row of quick actions, then cards.
- New **Proposal Studio card** on every home screen. It shows estimates in progress, proposals awaiting approval, proposals sent and waiting on a reply, and recently awarded projects. Each item links to its record.
- New **Approvals card**: items waiting for you, such as Ask DPG actions, proposals to approve and change orders, with Approve/Review buttons.
- Quick actions are set per role, for example: New lead, New estimate, Log communication, Upload media, Ask DPG.
- Easier on the eyes: fewer competing boxes, a calmer color mix, consistent spacing, and lists you can collapse. Works on phones.

## 2. Proposal Studio as the hub from estimate to project
- Tabs: **Estimates (draft and review) → Proposals (approved and sent) → Accepted / Awarded → All**.
- Each row shows the customer, version, status, price (only for roles allowed to see it), PDF count, last activity and the next step.
- A "New estimate" button starts there. The existing estimate workspace and proposal editor open from the Studio with a stage bar across the top. No calculations change.
- Visible to all roles in the menu. Editing is limited by role, as decided above.

## 3. Approvals Center
- One page, `/os/approvals`, that collects pending Ask DPG actions, proposals waiting for approval, and change orders waiting for approval.
- Each item shows what is being asked, who asked, what it would change (current vs. proposed), and when it expires.
- Approve and reject re-check your permission and whether the record changed since the request. Approvals expire after 15 minutes and can only be applied once.
- Added to the menu and to the bell notifications.

## 4. Communications
- Tag teammates with **@mentions** in notes and messages. A tagged person gets a notification and the item appears in their "Mentions" filter.
- A single timeline on each customer, opportunity and project, combining notes, emails and calls.
- Faster filtering by type, person and record. Clearer layout on phones.
- Email sending stays off until a sending domain is verified. SMS and WhatsApp show "Not connected", with setup steps.

## 5. Media Studio, visible and expanded
- Media Studio added to the menu for all roles. Website-specific controls stay limited to admin and marketing roles.
- Categories: before, progress, completed, video, renderings, marketing, proposal and website media.
- Each file can be linked to one or more projects and placed in albums with tags. A file is stored once and reused everywhere it's linked.
- Upload several files at once by drag-and-drop, with progress bars, retry and previews.
- Project photos are **private by default** and shown through short-lived secure links. Using a file on the public site requires marking it published.
- **Safe archive**: archiving moves a file to Trash and never deletes the stored file. Files still used by a proposal, a website spot or a blog post can't be permanently deleted. Only admin can empty Trash.
- Media tab on project pages, and a media picker in Proposal Studio. Existing website placements and old links keep working.

## 6. Automation framework (n8n-ready)
- A reliable event log. Events are recorded only after the real action succeeds, for example: lead created or assigned, proposal sent, project awarded, milestone completed, change order approved, media uploaded, invoice overdue.
- An outbox that delivers events to n8n with signed requests, retries and a failure list. Each event has an ID, so a retry never delivers it twice.
- Inbound callbacks from n8n are signature-checked. n8n can only call a few narrow actions: create a task, create a notification, draft a message, record a run result. It cannot change financials or act as a user.
- Importable n8n templates in `docs/n8n/` for the 10 automations, plus setup steps.
- Built-in daily briefing that doesn't need AI or n8n. It summarizes new leads, follow-ups, quiet proposals, overdue invoices and project concerns from real data.

## 7. Automation Center (admin)
- Connection health, a status per workflow (Active, Paused, Not connected), real run history, failed deliveries with a safe Retry button, and on/off switches.
- No simulated runs. If nothing ran, it says so.

## 8. Admin and status
- The Admin page shows real status for AI usage and limits, email domain, messaging, n8n, storage usage, recent integration errors and audit history.
- Switches to turn off costly integrations, such as live voice and automations.

## Out of scope / blocked
- Multi-company: not planned. DPG only.
- Live n8n runs need your n8n instance plus a shared secret.
- Email needs a verified sending domain.
- SMS, WhatsApp and phone need a provider account.

## Technical details
- Migrations (additive only): `domain_events` (outbox: id, type, version, entity_id, actor_id, payload, status, attempts, next_attempt_at, delivered_at, last_error), `automation_settings`, updates to the existing `automations`/`automation_runs` tables, `communication_mentions`, `media_collections`, `media_project_links`, `media_tags`, new `media` columns (category, visibility, archived_at, processing_state), and a private `project-media` bucket with role-based storage policies. RLS and grants on every table.
- Events are inserted inside the same database functions or triggers as the business write, so an event can't be recorded for a failed action.
- Outbox delivery: a server route `/api/public/automation/dispatch`, triggered by a cron job that checks a cron secret. Requests are signed with HMAC-SHA256 using `N8N_WEBHOOK_SECRET`, which is requested only when you connect n8n. Inbound callbacks: `/api/public/automation/callback`, with signature, timestamp and replay checks, and run as a narrow service role on allowlisted actions only.
- Approvals: reuse `ai_actions` with expires_at, a one-time idempotency key, and a revision check.
- Studio: `/os/proposals` gets tabbed queries. `/os/estimating` index redirects to the Studio, and the detail routes stay as they are. The nav allows all roles, with server and RLS rules unchanged.
- Media archive changes from deleting stored files to a soft archive, with a check for usages before permanent deletion. This is checked against the existing media-reference rules.
- Tests: outbox idempotency and retry, webhook signature and replay, approval expiry and single use, media reference guard, private media access by role, and role visibility. Then a browser walkthrough as Dave plus a non-admin role on desktop and phone, the build, and a completion report.
