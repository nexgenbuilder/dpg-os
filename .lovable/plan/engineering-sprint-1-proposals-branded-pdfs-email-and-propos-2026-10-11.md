# Engineering Sprint 1 — Proposals, branded PDFs, email, and proposals from Ask DPG

## Answer to your question
Proposals will be created from Ask DPG, in both typed chat and voice. You won't need a separate section. Ask DPG builds a proposal draft from a real estimate. Then you review it and tap Approve on screen. Voice can start a draft and talk you through it, but the approval step always happens in typed chat or in Proposal Studio. That's the rule we already use for voice. Proposal Studio stays the place where you edit and export.

## Work, in order
1. **Baseline check.** Run tests, typecheck and build. Check migrations against the live database. Write down the results in a new checkpoint doc. Fix only confirmed regressions.
2. **Security audit.** Sign in as each role and check what the database actually returns. Sales and field must never see costs, markups, margins, vendor rates or budgets. Close any gaps with additive policy migrations, plus a regression test for each fix.
3. **Branded PDF engine (main deliverable).**
   - The PDF is created on the server from the approved version's frozen data. The shared pricing engine is the only source for every number.
   - Contents: logo, contact and license info, customer, property, title, date, proposal number and version, introduction, scopes, base price, options, alternates, allowances, exclusions, payment schedule, assumptions, terms, validity and an acceptance block.
   - Pages break cleanly, page numbers sit in the footer, and long scopes are handled.
   - Only approved photos can appear. No stock images are used as a stand-in for a customer's project.
   - First template: **Luxury** (dark editorial, DPG orange accent). It is set up so Essential and Detailed can be added later.
   - Stored privately with a document ID, version, template, creator, timestamp, status and checksum. Documents are never overwritten; a revision creates a new document.
   - Downloads go through a protected server endpoint that checks permissions. The browser print option stays as a fallback.
4. **Proposal Studio upgrade.** A step-by-step flow: open estimate, check the customer and project, review scopes and options, edit customer-facing text, see what's missing, preview, choose a style, approve or revise, generate PDF, prepare email, send, view history. Approved versions stay locked. Works on mobile.
5. **Ask DPG proposal actions.**
   - New tools: find estimate or proposal, check if it's ready, summarize missing info, draft customer-facing descriptions, and "generate PDF" (behind an approval card).
   - Sending email is only ever proposed. A person must confirm it in Studio or in the approval card.
   - Every action is recorded in the existing AI action log.
6. **Email delivery (Lovable Emails).**
   - Uses the built-in email service; no outside provider needed.
   - Composer: pick recipients from linked contacts, review the list, edit subject and message, confirm before sending.
   - A safeguard blocks duplicate sends. Each email is logged with its message ID, sender and time, linked to the customer, opportunity and estimate. It's only marked sent once the email service accepts it.
   - **Limitation:** the email service doesn't support attachments. The email will contain a secure, expiring download link to the PDF instead.
   - Until your domain is verified, Send stays turned off with a clear notice.
7. **Communications timeline.** One timeline for emails, calls, SMS logs, notes and meetings, using the records that already exist.
8. **Lifecycle check.** Run the full chain once with test records: inquiry, lead, opportunity, estimate, approval, PDF, email (or the disabled-send notice), log, award, original budget, materials, change order.
9. **Multi-company readiness.** Document who owns each kind of record today. Add a company-settings layer (branding, license, contact, terms). Stay single-company for now; no partial tenant migration.
10. **Report.** The 9-item completion report you asked for, plus setup notes.

## What I need from you
- **Email domain:** none is set up yet. To send emails you need a domain you own (for example, notify.dpgoutdoorliving.com). I'll show the setup button once we start.
- **Company details for the PDF:** the license number, phone, email, address, standard terms, payment schedule and validity period. Until you send them I'll leave clear placeholders. I won't invent any of them.

## Technical details
- PDF rendering: `pdf-lib` with embedded fonts inside a server function, which is compatible with the Worker runtime. Layout lives in a template module that only reads `buildProposal()` output from `src/lib/estimating/proposal.ts`.
- New private storage bucket `proposal-documents`. New additive table `proposal_documents` with these columns: id, estimate_id, version_id, template, status, storage_path, sha256, created_by, created_at, and a nullable organization_id for later. RLS uses `can_write('estimating')` and the existing role helpers. Downloads are served through an authenticated server route that streams the file.
- New additive table `email_deliveries` with a unique idempotency key and links to communications.
- The email template is scaffolded with Lovable app emails and sent from a server function only.
- Assistant: new tools go in `tools.server.ts`. Writes go through the existing approval-card pattern. Voice tools stay read-only.
- Tests: proposal-to-PDF field whitelist (no cost leakage), multi-page layout, idempotent send, provider disabled, and role denial checks.
