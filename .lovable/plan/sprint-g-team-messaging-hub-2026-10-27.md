# Sprint G: Team Messaging Hub

Order after this sprint: H (voice and AI messaging), then I and J (personal assistants). I'll stop for your review after G.

## What you'll get
- A **Messages** section in the portal, on every role's menu and in the phone bottom bar, with an unread badge.
- **Direct messages** with any teammate, **group conversations** with a name, and **project threads**: each project, opportunity and bid gets one team thread, opened from a "Team chat" button on that record.
- In a conversation: replies in a side thread, reactions, @mentions (these trigger the existing notifications), photo and file attachments (kept private), edit or delete your own message (shows "edited" or "removed"; the history is kept), and pinned messages.
- **Mark as decision:** a message can be flagged as a decision and linked to a project, estimate line, proposal, change order or vendor price. The decision shows on the project timeline and Ask DPG can find it. It is labelled "Team decision, not a customer approval".
- **Unread and read status:** per-conversation unread counts, "seen by", and mark all read.
- **Search** by phrase, person, project, date or "has attachment". You only see conversations you belong to, and project threads only if you can open the project.
- **Notification settings:** all messages, mentions only, or muted, per conversation.
- **Ask DPG (read-only this sprint):** "what did the team decide about the lighting change?" searches only your messages and links to them. Drafting and sending messages through Ask DPG comes in Sprint H.
- **Phone layout:** a conversation list, then the full-screen chat, with the composer kept visible above the keyboard.

## What stays the same
- Customer communication logs (calls, emails, notes) stay as they are. Team chat is internal and never appears in customer documents.
- Your existing mentions and notifications are reused, not replaced.

## Acceptance check
As two different demo users: one posts in the Alvarez project thread about a paver substitution, links it to the estimate line and marks it as a decision. The other gets an unread badge and a notification, replies and reacts. The decision appears on the project timeline, and Ask DPG answers "what was decided about the pavers?" with a link to it. A user without access to the project can't see the thread anywhere, including search and Ask DPG. Checked on desktop and phone.

## Technical notes
- New tables in one additive migration, each with grants and row-level access rules:
  - `team_threads`: kind DM/GROUP/RECORD, title, related_type/id, created_by
  - `team_thread_members`: role, notify level, last_read_at, muted
  - `team_messages`: thread, parent_id for replies, body, attachments jsonb, is_decision, decision_ref, pinned, edited_at, deleted_at (soft delete only)
  - `team_message_reactions`
- Access goes through a security-definer `can_access_thread()`. Members can always see their thread. A RECORD thread also requires the user to be able to read the linked record (same rules as that record), so project permissions carry over.
- `start_direct_thread(user_id)` and `get_record_thread(type, id)` are idempotent RPCs, so there are never duplicate DMs or project threads.
- Live updates use realtime on `team_messages` for members. Unread counts come from `last_read_at`.
- Attachments go to a private `team-files` bucket with signed links and storage rules tied to `can_access_thread`.
- Mentions write to the existing notifications table.
- The timeline adapter (`src/lib/events`) gains a read-only source for decision messages, with module "Team" and type "decision".
- New Ask DPG read-only tool `search_team_messages` (RLS-scoped, returns links).
- Tests cover: access rules (non-member, record without permission), DM idempotency, unread math, decision events in the timeline, and search scoping.
- Roadmap and AGENTS.md get a rule: team chat is separate from customer communications and decisions are flagged messages, not approvals.
