# Document engine checkpoint (Engineering Sprint 1)

Implemented
- Server PDF engine: `src/lib/proposals/pdf-template.ts` (pdf-lib, Luxury template) renders only the customer-safe `Proposal` model.
- `src/lib/estimating/proposal-meta.ts` is shared by Proposal Studio and the server so on-screen and PDF data match.
- Storage: private bucket `proposal-documents`; table `proposal_documents` (migration 0010) with checksum, pages, template, creator. Insert/select only (no update/delete) so sent documents are never overwritten.
- Access: estimating writers or admins only (RLS on table and storage objects); downloads use 10-minute signed URLs.
- Ask DPG tools: `proposal_status` (read) and `generate_proposal_pdf` (needs approval; excluded from voice).
- Tested: 132 unit tests incl. multi-page PDF; generated a real 3-page PDF in the preview as Dave.

Still open
- Email delivery: blocked until a sender domain is set up (no attachments; link-based delivery planned).
- Essential/Detailed templates, approved photography, Studio step wizard, unified timeline, role-denial browser tests, full lifecycle run, tenant ownership doc.
- Company license/phone/email/terms/payment schedule show as PLACEHOLDER until entered in Admin.

## Sprint 2 slice (DPG Intelligence)
- Proposal Studio in the menu (owner/admin, estimator) with an index of every version.
- Ask DPG restyled to portal colors (panel included); copy, regenerate, try-again, suggestion chips, clearer approval card.
- New tools: `review_estimate` (read; selling price only for estimating writers) and `change_draft_scope` (approval; rechecks role, lock status, scope ownership and revision; removal is non-destructive EXCLUDED; new scopes start unpriced).
- Usage logging per chat answer (`ai_usage_events`, migration 0011) and an Admin usage card.
- Verified: asked to change an approved version; assistant refused and offered a revision.
- Open: pending-action table with expiry, voice approval cards, knowledge documents, usage caps, role-denial tests, lifecycle run, email (domain).
