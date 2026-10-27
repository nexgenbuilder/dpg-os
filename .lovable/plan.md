# Bid Studio Completion Pass

Continues the existing Bid Studio. No new estimating model, session table or proposal pipeline. Media Hub follow-ups, Vendor Cost Intelligence, timeline and personal assistants stay out of this pass.

## Audit: what exists vs what is missing

| Area | In code today | Missing |
|---|---|---|
| Saved bid sessions (BS-1) | Done and verified: atomic start, reopen, pause/resume, private transcripts | Proof that the same session works across devices and in voice |
| Side-by-side workspace (BS-2) | Conversation docks beside the estimate on wide screens; approved actions refresh the estimate | Tabs on phones and tablets; highlighting what changed; pending/failed/stale states in the estimate |
| Showing AI changes | Approval card shows the tool and its inputs | Before → after values, reason, basis and source on the card and in the estimate |
| Basis per line (BS-4) | Not present | Verified / Estimated / Assumption label and source on each cost line |
| Version comparison (Sprint 16) | Compare two versions in Version history | Line-level differences (added, removed, changed); "Start a draft from this version" from the comparison |
| Approvals (BS-8) | One-time, 15-minute expiry, voice cards, hands-free | Stale-record check (the version changed or was locked after the card appeared) |
| Customer creation | Works | **Confirmed defect:** if the customer saves but the linked lead fails, the lead error is ignored and the assistant reports full success |
| Proposal separation | Customer-safe proposal model and PDF | Test confirming internal costs, vendors and margin never reach the proposal output |
| Open questions, project documents, scenarios, internal PDF (BS-3, 5, 6, 7) | Not started | Deferred to the next pass, except restoring a version as a draft (part of comparison) |

The roadmap marks BS-1 done while "BS-1…BS-7" is still open. It will be split into separate lines.

## What we will build

### 1. Workspace on every screen size
- Wide screens: keep the docked conversation.
- Phones and tablets: a sticky **Estimate / Conversation** switch at the top of the bid page. Both views share the same version and session, and the choice is kept in the page address so a reload returns to the same view.
- A small status strip in the estimate: "Waiting for your approval", "Updated just now", "Action failed — nothing changed", or "This version changed since the card was shown."

### 2. Visible AI changes
- When Ask DPG proposes a scope change, the approval card shows **before → after** for each affected field, the reason, and the basis (Verified / Estimated / Assumption) with its source if one was given.
- After approval, changed scopes and lines get an outlined "Changed by Ask DPG" marker with Added / Modified / Removed and the previous value. A "Recent AI changes" list sits at the top of the estimate. All of this comes from the existing audit history, so it survives reloads and shows on other devices.
- Totals always come from the existing calculation engine. The assistant only reports totals it reads back after the change.

### 3. Basis on cost lines
- Each cost line can be marked Verified, Estimated or Assumption, with an optional source. Verified requires a source.
- Lines show a small badge. A summary in Review says, for example, "4 lines are assumptions". A line without a basis is shown as Unknown, never as Verified.
- Ask DPG must state the basis when it proposes a line.

### 4. Version comparison and restore
- Comparison shows line-level differences grouped by scope (added, removed, changed quantity or rate), plus totals and margin from the engine.
- "Start a draft from this version" uses the existing revision clone, so the source version is never changed.

### 5. Action hardening
- Approval cards record the version's last-updated time when proposed. On approval, if the version has changed or been locked since, the action is refused with a clear message.
- Customer creation reports partial results honestly ("Customer saved; the lead could not be created: …") and offers a retry for only the missing part. A second retry creates no duplicate customer.
- Every write tool returns an explicit success, partial or failure result. The chat shows it as-is and never says "done" for a failure.

### 6. Tests and acceptance
- Automated: stale-approval refusal; locked-version refusal; expired/reused approvals; partial customer creation; basis rules (Verified requires a source; basis never changes totals); comparison diff; proposal output contains no internal cost, vendor or margin fields.
- Browser run as Dave on the Los Altos bid: change a scope by chat → highlight and totals update without a reload; repeat by voice approval; compare v1 and v2; start a draft from the older version; reload on phone width and confirm the same conversation and estimate.
- The roadmap will separate "built", "automated checks pass" and "live acceptance done", and leave the real-DPG-job test open for you.

## Technical details
- Additive migration: `estimate_cost_lines.basis text` (VERIFIED/ESTIMATED/ASSUMPTION, nullable) + `basis_source_ref text`, with a validation trigger requiring a source for VERIFIED; `ai_action_requests.record_version_at timestamptz` (nullable) for the stale check.
- `change_draft_scope`: compute before/after from current rows before proposing, store them in the approval request args, and re-check `estimate_versions.updated_at` and lock status at execution.
- Change markers read `audit_events` (record_type estimate component/version, previous_value/new_value) filtered to the version, through the existing RLS-scoped client.
- Mobile tabs: `?view=estimate|chat` search param on `/os/estimating/$id`; below `xl` the bid panel renders as the Conversation tab instead of stacking.
- Comparison diff: a pure helper in `src/lib/estimating/` with unit tests; restore uses `clone_estimate_revision`.
- `create_customer`: check lead insert errors and return `{ created: "partial", contactId, leadError }`; the retry path reuses the existing duplicate check.
- No changes to `calc.ts` rules, proposal lifecycle or locks.
