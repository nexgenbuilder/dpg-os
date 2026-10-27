# DPG CRM 2.0: Sprint plan for everything new and missing

We run one sprint at a time and stop for your review after each one. Each sprint ends with tests, a browser check as a real user, and a roadmap update. The roadmap update separates three states: built, tested automatically, and accepted on a real job.

## Already built (no new sprint)
- Bid Studio: saved sessions, side-by-side workspace with mobile tabs, AI change markers with before/after, sources and basis, line-by-line version comparison and restore, open questions, project documents Ask DPG can cite, what-if pricing, internal estimate PDF, one-time approvals by chat, voice and hands-free.
- Media Hub: three visibility levels, guided upload with project, proposal and tags, AI suggestions, proposal photos, video cover-frame suggestions.
- Timeline foundation: shared event contract, project History and Roadmap views, Ask DPG catch-up.

## Sprint A: Bid Studio acceptance and hardening
- Reconcile the BS-1 to BS-8 status in the roadmap and spec against the code.
- Stale-data protection: an approval is refused if the record changed after the card was shown.
- Retry safety, so repeating a request never applies a change twice.
- Clearer pending, success and failure states in the workspace.
- "What changed between the first estimate and the approved proposal": an Ask DPG tool built on the existing version comparison.
- A test proving proposals never show internal costs, vendors or margin.
- Full run-through on desktop and phone: start a bid, revise it by chat, then by voice, compare versions, produce a proposal, then resume on another device.
- Checkpoint: the real-job test with Dave is listed as the remaining live step.

## Sprint B: Media Hub, part 1 (capture and review)
- Phone camera capture, a progress bar for each file, retrying failed uploads without losing successful ones, and resuming after a dropped connection.
- Keep the original file plus its capture date and size.
- Flag exact duplicates (same file fingerprint) and likely duplicates. Nothing is deleted automatically.
- New fields: construction stage (before, in progress, completed, uncertain), project area or zone, links to a milestone or change order.
- A review queue for low-confidence AI suggestions, with "suggested" and "confirmed" labels kept apart.
- Bulk tag, reassign, archive and confirm.
- A history of uploads, edits, visibility changes and archives, shown on the timeline.

## Sprint C: Media Hub, part 2 (understanding and search)
- Natural-language search, e.g. "completed paver patios in Lafayette" or "unreviewed site photos from last week". Ask DPG turns the request into filters and returns only media the user can see.
- Plans and specs: read their text and any dimensions, with page references and a confidence level, marked "needs verification". These can never feed a bid quantity directly.
- Videos: preview several sampled frames (where the browser can extract them) and summarise them.
- Attach media to estimate lines and scopes, and open it from them.
- Before/during/after comparison view.
- A marketing gallery that only accepts Website-approved assets, with explicit approval to promote a photo.

## Sprint D: Vendor Cost Intelligence, part 1 (import)
- Upload a CSV or Excel file, map its columns, preview and validate rows, flag duplicates, list rejected rows.
- PDF quotes, invoices and receipts read by AI into the same preview. Nothing goes live without review.
- Import history: file, who uploaded it, when, and status.
- Manual entry for one-off prices.
- Acceptance needs your real vendor file (blocked until you send one).

## Sprint E: Vendor Cost Intelligence, part 2 (catalog and estimates)
- A master product list linked to each supplier's own SKUs. Uncertain matches wait for confirmation and are never merged automatically.
- Unit conversions, package sizes, coverage, waste, minimum orders, freight and surcharges.
- Price states: current verified, last known, expired, missing.
- In the estimate: price source and age on each line, side-by-side supplier comparison on comparable units, extended costs from the shared engine, a snapshot that stays fixed when the catalog changes.
- Estimated vs actual costs per project, read-only. Approved budgets are never rewritten.

## Sprint F: Timeline completion
- Extend the event contract to customer records.
- Milestone view (lead, site visit, estimate, proposal, contract, planning, execution, completion, closeout) based on real dates.
- Project health: overdue tasks, missing documents, unresolved approvals, open pricing questions, inactive opportunities.
- Event labels: proposed, completed or verified, and "AI summary" vs confirmed fact.
- Task dependencies and a "blocked" state on the roadmap.
- Ask DPG answers to "who approved X", "what's blocking", "what did we promise", each with links to the source records.

## Sprint G: Communications Hub, part 1 (messaging)
- Direct messages, group conversations and project threads, built on the existing communications records so there is no second history.
- Replies, reactions, attachments, mentions, unread counts, read status, pinned decisions.
- Search by person, project, date, phrase or attachment.
- Link a message to a project, estimate line, proposal, change order or vendor quote, with the decision showing on the timeline.
- Notification preferences.

## Sprint H: Communications Hub, part 2 (voice and AI)
- Dictate a message and review it before sending. Push-to-talk inside threads.
- Ask DPG drafts a message, picks the recipient and shows a preview; it is sent only after approval and marked "AI-drafted".
- Message states: drafted, approved, sent, failed.
- Turn agreed follow-ups into tasks, with approval.
- Voice-call summaries, with consent and a set retention period.
- A chat "approved" never counts as a contractual approval.
- Email and text sending, blocked until a sender domain and an SMS service are set up.

## Sprint I: Personal assistants, part 1 (controlled)
- Each person's assistant uses their role, assigned work, mentions and saved preferences, within their permissions.
- Role-aware daily briefing: owner sees cross-project risks, estimator sees bids, project manager sees milestones and change orders, field team sees today's tasks.
- "Since your last visit" catch-up on the home screen and on the phone.

## Sprint J: Personal assistants, part 2 (team workflows)
- Assistant-drafted messages to coworkers, with project context attached and approval before sending.
- The coworker's assistant summarises only what that coworker is allowed to see.
- Project handoff summaries, and requests to confirm site conditions or deadlines.
- Suggested task owners and deadlines, which a person must confirm.
- A full log of who started each action, what the assistant proposed, who approved it and the result.
- Final check: Dave's phone scenario from start to finish.

## Later (as agreed)
- SOPs and operational intelligence, after Vendor Cost Intelligence.
- More assistant autonomy, only after Sprint J proves the controls.

## Blockers to resolve along the way
- Real vendor files (Sprint D/E acceptance).
- Email sender domain and SMS provider (Sprint H sending).
- Dave's real-job run-throughs (live acceptance for each workstream).

## Technical notes
- All new tables are additive, go through the migration journal, and have row-level access rules plus grants. Never `drizzle-kit push`.
- Every AI write goes through the existing one-time approval claim. Money always comes from `calc.ts`.
- The timeline stays a read-only adapter. New history comes from the records that already hold it.
