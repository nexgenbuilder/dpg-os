# DPG Intelligence: everywhere, voice, and reliable saved history

To answer the question: the voice side has not been built yet. Only the text chat on the Ask DPG page exists today. This plan covers the rest.

## 1. Assistant on every portal screen, for every role
- Add a floating "DPG Intelligence" button to the portal frame, bottom-right on desktop and just above the mobile bottom bar. It shows on every /os screen and for every role (owner, sales, PM, field, accounting, estimator).
- Tapping it opens a side panel (a full-height sheet on mobile) with the same chat, conversation list, and voice controls. You never leave the screen you're on.
- Context aware: when you open it from a lead, project, opportunity, property, contact or company page, the new conversation is tied to that record ("Ask about this project…"). Its answers still only use records that person can see.
- The Ask DPG page stays in the menu as the full-screen view of the same conversations.

## 2. Saved history that holds up
- Fix the bug where reopening a conversation right after an answer looks blank. Refresh the saved messages and the conversation list as soon as each answer finishes saving, and avoid showing stale empty data.
- The panel's conversation list shows recent threads with their titles and when they were last used. You can continue, rename or delete one, and the same threads appear on both the panel and the Ask DPG page.
- Voice conversations are saved as text transcripts in the same threads, so spoken and typed history live together.

## 3. Voice
- **Push-to-talk dictation:** a microphone button in the message box. Hold or tap to record, the speech becomes text in the box, you review it, then send. Uses workspace AI credits.
- **Live spoken conversation:** a "Talk" button starts a two-way voice call in a warm feminine voice. DPG Intelligence greets you briefly, then you talk naturally and can interrupt it. During the call it uses the same read-only business tools (pipeline, projects, money owed, materials, follow-ups, workload).
- Live captions show in the panel while you talk, and an End call button stops everything right away.
- Consequential actions (for example creating a task) are never done by voice alone. They show up as an Approve/Cancel card on screen.
- Clear states: connecting, listening, speaking, microphone blocked, and out of credits. No fake success.

## 4. Verification
- Sign in as Dave and as a non-owner role, open the assistant from several screens (including mobile width), ask a question, reopen the thread, and confirm history is there.
- Test dictation and a live call: hear audio both ways, ask a business question, interrupt, end the call, and confirm the transcript is saved.

## Technical details
- New `AssistantLauncher` + `AssistantPanel` (shadcn Sheet) mounted inside `OsShell`. The panel reuses `AssistantChat` and `AssistantRail`. Record context comes from the current route params (`context_type` / `context_id` on thread creation).
- History: in `AssistantChat` `onFinish`, invalidate `["assistant","messages",id]` and threads. Set `staleTime: 0` on the messages query. Key `useChat` by threadId, and seed it only once the data has loaded.
- Dictation: `src/routes/api/transcribe.ts` (authenticated with a bearer token) calls `openai/gpt-transcribe` through the gateway. Client `useDictation` hook uses MediaRecorder.
- Live: follow the ai-apps-live-voice skill. Copy `live-relay.server.ts`, `use-live-voice.ts` and `live-vite-plugin.ts`, with client delegation to the existing caller-scoped business tools on `openai/gpt-6-astra`, using `openai/gpt-live-1` and a feminine voice. The relay checks the caller's session token before it opens. Transcripts go into `assistant_messages`, and no schema change is needed.
- No changes to financial logic, roles/RLS, or existing records. Automations stay out of scope.
