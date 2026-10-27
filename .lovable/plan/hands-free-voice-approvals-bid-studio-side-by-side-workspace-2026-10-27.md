# Hands-free voice approvals + Bid Studio side-by-side workspace

## 1. Hands-free mode during live voice

Today, when the voice assistant wants to do something (create a task, change a draft scope, generate a proposal PDF), it puts an approval card on screen and you must tap Approve. Hands-free mode lets you approve by speaking instead.

How it works:
- A "Hands-free" switch appears in the voice call bar. It is off by default and turns itself off when the call ends.
- When it is on and the assistant proposes an action, it reads back exactly what it will do ("Create a task for Tyler: order pavers, due Friday. Say 'approve' to confirm or 'cancel'.").
- You must answer with a clear confirmation word ("approve", "confirm", "yes, do it"). Anything unclear, silence for 30 seconds, or "cancel" leaves it pending; the on-screen card stays available either way.
- The spoken confirmation uses the same one-time, 15-minute approval as tapping: it works once and can't be reused or replayed.
- Every approval records how it was given (tap vs. voice) and the confirmation phrase heard, so the approvals history shows it.

Safety limits:
- Only the person signed in on that call can approve, and only for actions they are already allowed to do.
- Money-sensitive actions (generating a customer proposal PDF, changing a draft scope) require a second spoken confirmation after the readback.
- Nothing that sends to customers, approves an estimate version, or touches locked/accepted versions can ever be approved by voice.

## 2. Continue Bid Studio: side-by-side workspace (BS-2)

- On an estimate's Bid Studio page, the saved bid conversation sits next to the estimate on desktop (chat left, scopes/totals/progress right), and as swipeable tabs on mobile.
- When the assistant changes a draft scope (after approval), the estimate side refreshes immediately and highlights what changed.
- Totals always come from the shared calculation engine; the chat never displays its own math.

## Technical details

- Voice: add `handsFree` state in `assistant-voice.tsx`; send `session.update` to relay so the prompt includes readback/confirm rules. Relay (`live-relay.server.ts`) gets a new `confirm_pending_action` tool, available only when hands-free is on, that calls the existing `decideVoiceAction` with the tool_call_id and the transcribed phrase; server validates the phrase against an allowlist and enforces double confirmation for sensitive tools.
- Migration: add `decided_via text check in ('tap','voice')` and `voice_phrase text` to `ai_action_requests` (additive).
- Update `AGENTS.md` rule on voice: voice may approve its own proposed writes only in explicit hands-free mode with readback + one-time approval.
- Tests: phrase allowlist, double-confirm for sensitive tools, refusal of reused approvals, refusal when hands-free off.
- BS-2: layout change in `os.estimating.$id.tsx` using `bid-session-panel.tsx`; invalidate estimate queries on approved tool results.
