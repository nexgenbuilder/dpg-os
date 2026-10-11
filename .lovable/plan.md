# DPG OS — Sprint 3: DPG Intelligence, Voice, Automations & Platform Polish

## What you asked for, and the four answers that shaped it

- Separate conversations, listed in a sidebar, each with its own page and URL.
- Conversation history saved in the app database, tied to each signed-in account.
- AI usage billed from workspace credits (no key to paste, no key to rotate).
- Voice in two forms: a live spoken conversation, and push-to-talk that turns speech into a typed message.

Everything below is built on the assistant interface that already exists but does nothing yet, the automation/assistant tables that already exist but are unread, and the same permission rules the rest of DPG OS uses. Nothing is rebuilt.

## What gets built

### 1. The DPG Intelligence workspace (`/os/ask`)

A full-page conversational screen replacing the inert placeholder:

- Left rail: conversation list with titles, timestamps, a "New conversation" action, and the active conversation highlighted. Collapses to a drawer on phones.
- Center: the message thread — your messages as filled bubbles, assistant answers as plain text on the page with readable markdown, tables and record links as they stream. A "Thinking" shimmer while the assistant works, and a Stop control that keeps whatever arrived.
- Bottom: one composer holding the text field, the microphone button, and the send control. It stays focused while you chat.
- The assistant's identity uses a DPG-specific mark, never a generic sparkle icon.

Each conversation has its own URL (`/os/ask/<id>`), so reloading or opening a link restores that exact conversation and its history. Creating a conversation navigates to its new URL.

### 2. Real answers from your own records

The assistant answers only from live, permission-scoped queries — it is told never to guess a number, a name, or a status, and to say plainly when the data does not answer the question.

Questions it will handle: pipeline and proposals needing attention, projects over budget, what happened on a job, who has not been followed up with, revenue tied to a project, materials still needed, and what to focus on today.

Answers arrive as structured cards, not walls of text: a KPI summary, a small table, and clickable links into the customer, project, estimate or invoice being discussed. Each figure matches what the same screen shows you, because the assistant reads the same records through the same rules — it never keeps its own copy of the numbers.

### 3. Voice

- **Live spoken conversation** — a talk screen with the states a real call needs: ready, connecting, listening, you're speaking, thinking, speaking, interrupted, muted, disconnected, permission denied, connection error. A live transcript of both sides, mute, interrupt, end, and a switch back to text. The waveform only moves with real audio.
- **Push-to-talk** — hold the microphone in the composer, speak, release; your words appear as an editable message before anything is sent.

Both share the same saved conversation, so a spoken exchange remains readable afterwards. Voice never asks you for a key and never puts one in the browser.

### 4. Actions the assistant proposes, you approve

Any request that would change data produces a review card first: what it intends to do, which record, current value versus proposed value, missing information, side effects, and whether your confirmation is required. Accept, reject, or edit. States reflect the real server outcome — pending, done, failed, permission denied, or "the record changed since this was proposed".

Voice-built proposal changes follow the same rule: the assistant can suggest a scope edit on a draft, and you accept or reject it. Locked, approved, or sent versions cannot be touched by a spoken instruction.

### 5. Contextual assistant entry points

An "Ask DPG" control on customer, opportunity, project, estimate and proposal screens opens a drawer that already knows which record you are looking at, shows that record's name, and offers a jump into the full conversation.

### 6. Automation Center

A single screen for the business automations, reading the automation records and their real run history that already exist in the database: enabled/disabled, last run, run count, trigger, and any recorded errors. The planned workflows (lead follow-ups, milestone and budget alerts, procurement tasks, executive briefings, media processing) are listed with their purpose and an honest "not connected" status where no service behind them exists yet. Nothing is shown as running that is not running, and nothing can be switched on without its service.

### 7. Integrations Center and AI settings

The admin integrations list stops being hard-coded text and reports real state: connected, not configured, or needs attention. The AI section shows that answers are running on workspace credits, with usage guidance and a clear pointer to where credits are managed. Email, SMS, telephone, calendar, storage, accounting and workflow-engine connections each show their true status and what would be needed to connect them.

### 8. Notifications and approvals

Notifications and pending assistant approvals are presented together, prioritised, each with a link to the record it concerns. Only real events appear.

### 9. Final consistency pass

Navigation, record links, dialogs, empty/loading/error states, button labels, keyboard access, contrast, and layout overflow across the authenticated platform — on phone, tablet and desktop. No business logic is rewritten.

## Honest limits in this sprint

- Email, SMS, telephone, calendar, storage, accounting and the workflow engine have no connected service, so those actions stay visibly unavailable rather than pretending to work.
- Private project media, server-generated PDFs, and multi-company tenancy remain outside this sprint.
- A live spoken call needs a real microphone and a person. The connection and the assistant's spoken replies are wired and checked end to end, but the audible conversation itself needs your test to confirm.

## Technical details

### Database (one additive migration, no existing table altered)

- `assistant_conversations`: id, owner (user id), title, created/updated timestamps, optional record context.
- `assistant_messages`: id, conversation id, role, content parts, created timestamp.
- Both with RLS enabled, scoped so only the owner (and an owner/admin) can read or write, plus grants. Existing `automations`, `automation_runs`, `ai_summaries`, `ai_actions` and `notifications` are read and written as they already stand — no schema change to them.

### Server boundary

- `src/routes/api/chat.ts` → `src/lib/chat.server.ts`: streaming assistant endpoint. Validates the request, verifies the caller's session, builds a per-request database client carrying that caller's credentials so every assistant read is filtered by the same row-level rules the user is subject to. Admin service credentials are not used here.
- Provider construction and the AI key stay server-only; the key is read inside the request. Responses are streamed, never buffered.
- Read tools are defined with narrow input schemas and run through the same authorization; write tools require approval and execute only through a separate confirmed server call that re-checks permissions and whether the record has changed.
- Estimate version locks, approved budgets, change-order accounting and existing calculations are untouched; assistant tools read them and may only edit scopes a human could edit in the same place.

### Voice

- `src/lib/live-relay.server.ts` (server relay), `src/hooks/use-live-voice.ts` (browser hook), `live-vite-plugin.ts` (development adapter), plus a dispatch for `/api/live` at the front of the existing server entry, keeping current error handling intact.
- Live spoken calls use the gateway's live-voice service; push-to-talk dictation uses the gateway's transcription service. The browser never holds a credential; the app server opens and holds both control connections.
- Model choices come from the verified workspace listing: `openai/gpt-6-astra` for reasoning and answers, `openai/gpt-live-1` for spoken conversation, `openai/gpt-transcribe` for dictation. All three were confirmed available and zero-retention for this workspace.
- Rate limits, credit exhaustion, refusals and denials surface in the interface with their real message and stop the work — no silent retries, no rephrasing, no model swapping.

### Frontend

- AI Elements primitives (conversation, message, tool, prompt input, shimmer) installed and composed, then restyled to DPG's black/charcoal/white/orange system; assistant text on the page with no bubble, user messages in a high-contrast bubble.
- Conversation list keyed by the route parameter so switching or reloading cannot bleed one conversation into another; chat window remounts per conversation.
- Reusable `AskDpgButton` and assistant drawer components for contextual entry points.

### Verification

- Unit tests for conversation ownership, tool authorization, approval state transitions, and the read-only guard that keeps assistant tools from writing.
- Typecheck, full build, lint, and the existing test suite.
- Authenticated browser walkthrough on desktop and phone widths: create two conversations, send a message in each, reload, confirm each restores its own history; confirm a business question returns real figures matching the underlying screens; confirm a proposed action shows current-versus-proposed and cannot write without approval; confirm Automation Center and Integrations reflect true status.
- Spot checks that CRM, estimates, proposals, projects, blog, media and appearance still behave as before.

### Stopping point

Sprint 3 ends with a written report: screens and components built, services actually reused, assistant endpoints actually connected, what voice testing did and did not cover, automation status, remaining backend needs, unconfigured providers, and all test/build results.
