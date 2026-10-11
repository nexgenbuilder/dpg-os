# Proposal Studio in nav, Ask DPG redesign, finish Sprint 1, Sprint 2 (DPG Intelligence)

## Decisions
- AI usage keeps running on workspace credits. The design leaves room for each company to add its own key later. No provider-key admin page this sprint; the Admin page shows the AI connection status and usage.
- Ask DPG matches the portal: the same dark or white colors, orange accents and a cleaner message layout.
- Voice stays read-only. Anything that changes data shows an on-screen Approve card.

## Part A: Quick wins
1. **Proposal Studio in the menu.** Owner/admin and estimators get a "Proposals" item. It opens a list of every proposal version with its status, price, number of PDFs and an "Open in Studio" button.
2. **Ask DPG redesign.**
   - The side panel and full page use the portal colors in both themes.
   - The conversation sits in a roomy centered column with clear message styling and record links shown as chips.
   - Each answer gets Copy, Retry and Stop buttons.
   - A small label shows the record you're asking about.
   - Approval cards are clearer, and voice controls sit right beside the message box.

## Part B: Finish Sprint 1
3. **Proposal Studio steps.** A progress strip shows Review, Missing info, Preview, Approve, PDF, Email and History. Missing items (license number, terms, linked client, scope descriptions) link straight to where you fix them.
4. **Company document settings.** Admin fields for license, phone, email, address, terms, payment schedule and validity days. These feed the PDF and remove the placeholders.
5. **Email delivery.** The composer and history are ready, but sending stays turned off with a clear notice until your sender domain is verified. Once it's verified: a proposal email with a secure PDF download link, confirmation before sending, protection against duplicate sends, and a record in Communications.
6. **One communications timeline.** Emails, calls, SMS logs, notes and meetings on each customer, opportunity and project.
7. **Role checks.** Sign in as sales, field and accounting to confirm they can't read costs, margins, rates or proposal PDFs. Fix any gaps.
8. **Full test job.** One run from inquiry all the way to change order. The checkpoint doc gets updated.

## Part C: Sprint 2, DPG Intelligence
9. **One central engine** behind chat, side panels, voice and Proposal Studio, built from these parts:
   - A list of tools, each with a written purpose, checked inputs, the roles allowed to use it, and whether it needs approval.
   - An approval system: a pending action is saved with an expiry time and the record's current version. When you tap Approve, the server checks your identity, permissions, that the record hasn't changed and that it hasn't already run. Approvals expire after 15 minutes.
   - Usage logging per request: user, model, tokens, success or failure and time taken, plus an admin daily usage cap.
10. **More read tools.** Lead details, opportunity details, estimate review (internal numbers only for roles that may see them), proposal status, communications history and financial summaries.
11. **Draft and action tools, all behind approval:**
    - Create a task
    - Suggest who to assign a lead to
    - Draft a customer email or project update (shown as text only, never sent)
    - Create an opportunity
    - Create a draft estimate
    - Change scopes on a draft (add, remove, change quantity, make optional or alternate, exclude)
    - Rewrite a customer-facing description
    - Generate the PDF
    - Prepare the proposal email (sending still needs your final confirm in Studio)
12. **Estimating by plain language.** Ask DPG turns a request into scopes and lines matched to your price lists. When nothing matches, she asks you to pick or define the rate and never invents a price. Every number is calculated by the existing pricing engine. Approved versions can't be edited; she offers to create a revision instead.
13. **Proposal Studio connection.** An "Ask DPG" button in Studio and on estimates. Approved changes refresh the preview right away.
14. **Voice.** Voice uses the same read tools. When you ask for a change by voice ("create a follow-up for tomorrow"), she prepares it and an Approve card appears on screen. Voice can no longer only send you to typed chat. Add clear handling for reconnecting and lost connections.
15. **Company knowledge.** Admins can add approved company documents (policies, estimating guidelines, procedures). Ask DPG searches them and names the source. Text in documents and notes is treated as information, never as instructions.
16. **Admin AI page.** The provider connection, usage by user and day, recent errors, the daily cap and the conversation retention period.

## Technical details
- Migrations (additive only):
  - `ai_pending_actions`: id, conversation_id, user_id, tool, args jsonb, target_type/id, target_revision, preview jsonb, status, expires_at, executed_at, result, idempotency_key unique.
  - `ai_usage_events`: user, conversation, model, input/output tokens, ms, status, error.
  - `ai_settings`: a singleton for the daily cap and retention days.
  - `knowledge_documents` and `knowledge_chunks`, with embeddings from `google/gemini-embedding-2` and pgvector.
  - A `company_settings.document_branding` editor UI (no schema change).
  - RLS on everything: own rows, or admin.
- Tool registry: `src/lib/assistant/registry.server.ts`. It wraps the existing `tools.server.ts` with metadata (roles, approval, side effects, output schema). The chat and the voice relay both use it.
- Approval execution goes through `src/routes/api/ai-actions.$id.ts`. It re-reads the record with the user's own database access, compares the revision, checks the expiry and uses the action's unique key.
- Estimate drafting uses `catalog.ts`, `buildEstimateInput` and `calc.ts`. Draft writes go to `estimate_scopes` and `estimate_cost_lines` only when the version isn't locked; the database's existing lock rules give a second check.
- New `src/routes/_authenticated/os.proposals.tsx`, plus a nav entry in `os-nav.ts`.
- Tests:
  - Registry permission filtering
  - Approval expiry, duplicate approval, a record that changed since the request, made-up IDs
  - Text inside customer notes trying to give instructions
  - Estimate drafting with missing rates or quantities
  - Locked-version refusal
  - Email disabled until the domain is verified

## Still blocked after this
- **Live email sending:** needs your verified sender domain.
- **Your own AI key, per company:** postponed by your choice.
- **WhatsApp, SMS and phone calls:** this work leaves room for them, but they aren't built.
