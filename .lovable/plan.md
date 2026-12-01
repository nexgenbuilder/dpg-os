# Ask DPG split-screen workspace

## What exists today
- The split view was built only inside a single bid: on a bid page, the chat sits next to the estimate on wide screens, and phones get Estimate / Conversation tabs.
- The full Ask DPG chat page and the pop-out assistant panel do not show the records they work on. Invoices, change orders, proposals and work orders open on their own separate pages.

## Goal
Whether you use the full Ask DPG page or the assistant panel on any screen, you can open the record you're discussing right next to the chat. You can watch a bid change as the AI drafts it, open any existing estimate, proposal, invoice, change order or work order, and edit it there without leaving the conversation.

```text
+---------------------------+-------------------------------+
| Ask DPG chat              | Workspace  [Bid ▾] [⤢] [x]   |
|  ...messages...           |  Los Altos – Version 3 (Draft)|
|  [approval card]          |  scopes / lines (editable)    |
|  > "open change order 4"  |  changed items highlighted    |
+---------------------------+-------------------------------+
Phone: tabs  [Chat] [Workspace]
```

## What you'll get
1. **Workspace pane beside the chat.** You can drag to resize it, make it full width or close it. Your layout is remembered, and each conversation remembers which record it had open.
2. **Opens on its own.** When Ask DPG creates or changes a bid, estimate, proposal, invoice, change order or work order, it opens in the pane and the changed items are highlighted.
3. **Pull up anything.** Use the "Open…" search in the pane, or ask "pull up the Alvarez change order". Recent records appear as quick tabs, so you can switch between several of them.
4. **Edit in place.** The pane uses the same editing tools as the record's own page, with the same permissions and lock rules. Approved, sent and accepted versions stay locked and offer "Start a new draft". Edits made with the AI still need approval cards, as they do today.
5. **Stays current.** When an approval runs, the pane refreshes. A link opens the record's full page.
6. **Hands-free by voice.** During a live voice call, everything above happens just by talking:
   - "Pull up the Alvarez invoice", "show me change order 4", "go back to the bid", "close that" all open, switch or close the pane.
   - "Change the paver area to 900 square feet" or "add a line for drainage" shows the change on screen. You then approve it the way you do now: tap, or say "approve" in hands-free mode. Pricing changes still need two confirmations.
   - "Read me the total" or "what changed?" gets a spoken summary of the record that's open.
   - If a request could match more than one record, it asks you which one you mean.
   - The voice call keeps going while records open and change.
7. **Phones:** Chat and Workspace tabs, with a badge when the AI changes the open record.

## Technical details
- New `WorkspacePane` that maps a record type to the existing editor components (estimate version and scopes, Proposal Studio editor, financial record for invoices, project change orders, work order and material list).
- Add it to `os.ask.$threadId.tsx` and `assistant-panel.tsx`. The bid page split stays as it is and reuses the pane.
- The pane state (type, id, open tabs) lives in URL search params (`?ws=estimate:<id>`), so reloads and shared links keep it.
- Tool results already return record ids. A small client mapping opens the pane after approved actions, plus a read-only `open_record` tool, so "pull up X" works in chat and voice. Live voice gets `open_record`, `close_workspace` and `describe_open_record` tools (read-only, no approval). The voice session tells the AI which record is open, so "this" and "that line" are understood. Edit tools keep the existing one-time 15-minute approval claim and hands-free validation.
- Saving only goes through existing mutations and invalidates React Query, which keeps RLS and locks as they are. There is no new table and no migration.
- Browser check as Dave, desktop and phone: create a bid through chat → it appears in the pane; open an invoice and a change order and edit one field.

## Out of scope
- Email sending (left for the end, as you asked).
