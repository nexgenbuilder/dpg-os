# Where we are, and what comes next

## Status
Not everything is built. We followed the agreed order: foundations and bidding first.

Done:
- Core CRM, pipeline, projects, the Proposal Studio, approvals, communications with mentions, branded proposal PDFs
- Ask DPG: chat, live voice, hands-free approvals, and creating customers, opportunities and draft bids
- Bid Studio: saved bid sessions, progress steps, split screen with phone tabs, change markers, a Verified/Estimated/Assumption label on every line, version comparison
- Media Hub core: visibility levels, guided upload, AI tagging, project and proposal links
- Demo vendor price lists

Not done yet:
- Bid Studio: AI-proposed cost lines, open questions, project documents, "explain this number" and what-if scenarios, internal estimate PDF
- Media Hub: photos inside the proposal PDF, AI for videos
- Vendor price-list import, waiting on real vendor files
- Blueprint: shared project timeline, communications hub, personal assistants
- Blocked on outside setup: email sending (needs a sender domain), n8n (no instance yet), company license and terms (waiting on Dave)
- Postponed: SOPs

## Proposed next steps (in order)
1. **Finish Bid Studio.** Ask DPG suggests cost lines from vendor prices, each labeled with its basis, and you approve them. Add an open-questions list, private project documents Ask DPG can cite, "explain this number", what-if scenarios that don't save, and an internal estimate PDF that's kept separate from the customer proposal.
2. **Finish Media Hub.** Selected photos print in the proposal PDF. Videos get AI-suggested descriptions.
3. **Vendor import.** Upload a CSV or spreadsheet price list, check the column matching, and keep price history.
4. **Blueprint foundation.** One shared event record per project feeds a read-only timeline on each project. The communications hub and personal assistants come after, with approvals still required.
5. **Live acceptance run** with Dave on a real job, on phone and desktop.

Each step finishes with tests and a check in the browser before the next one starts.

## Technical notes
- Additive migrations only. The shared pricing engine stays the only place totals are calculated.
- AI tools only propose changes. Every change goes through the existing one-time approval claim.
- Timeline events read from existing records. They don't create a second source of truth.
