# DPG CRM 2.0 — Phase 1 Spec: AI Bid Studio + Project Knowledge

Scope source: approved "DPG CRM 2.0 Locked Scope" plan. Extends existing modules; additive migrations only.

## Existing foundation (reuse, do not duplicate)
- Calculation engine: `src/lib/estimating/calc.ts` (+ tests). Only source of money math.
- Estimate model: `estimates`, `estimate_versions` (status locks), `estimate_scopes`, `estimate_cost_lines`, `estimate_factor_applications`; `clone_estimate_revision`, `assert_estimate_editable`.
- Workspace: `/os/estimating/$id`, Proposal Studio `/os/proposals`, proposal `/os/proposal/$versionId`, PDFs via `proposal_documents`.
- AI: `src/lib/assistant/*` (tool registry `tools.server.ts`, `review_estimate`, `change_draft_scope`), conversations tables, live relay, STT.
- Comparison: `version-comparison.ts`.

## Tickets

### BS-1 Bid sessions
- Table `bid_sessions` (estimate_version_id, assistant_conversation_id, opportunity_id/project_id, status OPEN/PAUSED/CLOSED, created_by). RLS: estimating/sales/admin write; others read.
- "Start bid with AI" button on opportunity, project and Proposal Studio. Creates estimate draft (if none) + linked conversation.
- Acceptance: close tab, reopen, same chat + same draft.

### BS-2 Split workspace
- New tab on `/os/estimating/$id`: "Bid Studio" — chat left, live estimate right (scopes, lines, direct cost, selling price, margin from `calc.ts`).
- Mobile: segmented toggle Chat / Estimate.
- Acceptance: AI-applied change updates totals without reload.

### BS-3 Open questions
- Table `bid_open_questions` (session, question, reason, status OPEN/ANSWERED/DISMISSED, answer, source_ref).
- Tool `record_open_question`, `answer_open_question`. Panel lists them; prompt instructs focused follow-ups only.

### BS-4 AI line items with confidence
- Add `estimate_cost_lines.basis` enum VERIFIED/ESTIMATED/ASSUMPTION + `basis_source_ref` (nullable, additive).
- Tool `propose_cost_lines` → approval card (accept all / per line / edit). Covers material, labor, equipment, subcontractor, additional; pricing stays engine factors.
- Rule: no quantity without basis; VERIFIED requires source_ref.

### BS-5 Project knowledge documents
- Private bucket `project-documents`; table `project_documents` (project/opportunity, file, kind PLAN/SURVEY/SPEC/PHOTO/CONTRACT/OTHER, extracted_text, pages, status).
- Extraction server function: PDF/DOCX/XLSX text + image understanding via AI gateway; stored per page.
- Table `document_findings` (document, page, kind MEASUREMENT/MATERIAL/CONFLICT/NOTE, value, unit, quote, confidence).
- Tool `search_project_knowledge` returns findings with citations; chat renders citation chips that open the page.

### BS-6 Explain + scenarios
- Tool `explain_line` returns engine breakdown (qty × rate × waste × factors) — text built from engine output, not AI math.
- Scenario compare: clone to draft revision, show `version-comparison` side-by-side.

### BS-7 Two outputs
- Internal estimate PDF (costs, suppliers, margin, risk flags, open questions) — separate template, internal roles only.
- Customer proposal: existing customer-safe pipeline unchanged.

### BS-8 Approvals hardening (carry-over)
- Table `ai_action_approvals` (tool, args hash, user, record revision, expires_at = +15 min, used_at). One-time use, re-check role/lock/revision on execute.
- Voice: proposals from live voice show the same on-screen card.
- Studio stepper: Discovery → Scope → Pricing → Review → Proposal.

## Voice (Phase 1 slice)
- Push-to-talk and live voice get read tools for Bid Studio (knowledge search, explain, open questions); writes produce approval cards (BS-8).

## Tests
- Engine: basis does not affect totals; responsibility rules unchanged.
- Approvals: expired / reused / stale-revision tokens rejected.
- Locks: AI tools refuse non-draft versions.
- Los Altos end-to-end: project with plan PDF → session → lines → proposal PDF.

## Order
BS-8 → BS-1 → BS-2 → BS-4 → BS-3 → BS-5 → BS-6 → BS-7. Review with a real DPG job before Phase 2.
