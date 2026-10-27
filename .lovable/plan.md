# Ask DPG: create customers and bids, voice-activated hands-free, finish BS-2

## Problem
Asking Ask DPG for a "new proposal for a new customer" fails: the assistant only has read tools plus three write tools (change draft scope, generate PDF, create task). It has no way to create a customer, lead, opportunity or bid. Hands-free can only be switched on by tapping.

## 1. New write tools (chat and voice, all approval-gated)
Each one shows an approval card (tap, or spoken approval in hands-free) and runs once through the existing 15-minute claim. Only roles that can already write that module can use them.
- create_customer: contact (name, phone, email) plus optional property address. Checks for likely duplicates by email/phone/name first and offers the existing record instead.
- create_lead: new lead linked to a contact, with source and project type.
- create_opportunity: from a lead or contact, with project type and scope notes.
- start_bid: starts a Draft bid (estimate + version + saved bid session) for an opportunity or project, reusing the existing start-bid logic. The chat then continues in that bid.
- add_draft_scope: adds a scope (Base/Optional/Alternate/Excluded) to a Draft version; pricing-sensitive, so two spoken confirmations.
- log_communication and update_record_status (lead/opportunity stage, task status) for everyday CRM upkeep.
- The assistant chains them: "new proposal, new customer" becomes create customer, create opportunity, start bid, each confirmed. Approving the bid as a proposal stays a human action in Proposal Studio.

Not allowed by AI: deleting records, approving/sending/locking versions, touching accepted or locked versions, changing prices or rates outside Draft scopes.

## 2. Turn hands-free on by voice
- Saying "turn on hands-free" / "hands-free mode" during a call asks for one spoken confirmation ("Say yes to turn on hands-free"), then flips the switch on screen. "Turn off hands-free" turns it off immediately.
- Still per-call, off by default, auto-off on hang-up; recorded in the conversation.

## 3. Continue BS-2
- Highlight what changed in the estimate after an approved AI action (brief accent on changed scopes/lines).
- Phone layout: Estimate / Conversation tab switch instead of side-by-side.

## Next after this
BS-4 (AI line items with confidence) then BS-3 (open questions), per the Bid Studio spec.

## Technical details
- New tools in `tools.server.ts` and voice proposal versions; extend `SENSITIVE_VOICE_TOOLS`. Inserts run as the user under RLS; existing `start_bid_session` RPC reused.
- Voice: add a `set_hands_free` client-side event from the live relay (no record change, no claim needed); phrase matching in `voice-confirm.ts` with tests.
- Tests: duplicate-customer detection, role denial for field staff, one-time claim for each new tool, hands-free voice phrases.
- Verify end-to-end as Dave: "new proposal for a new customer" through chat ends in a Draft bid with the conversation linked.
