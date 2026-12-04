# Production release checkpoint

- Validated unified release: `617ce27e10c545ef2a113b7be75f9da0e5b5c0ed`, merged via PR #15 at `690290657a82469a743168cb34733100b4d4172e`.
- This documentation-only commit is a fresh GitHub push to verify the repaired Lovable sync connection. No runtime or SQL changes.
- Lovable production database baseline: 35 applied Drizzle entries, matching the verified live ledger exactly. Pending tags 0035–0064. Do not replay applied history or fabricate journal rows. Require verified restorable backup and tracked migration execution before publication.
- First external assistant integration: Dave's existing authorized user, not Ricardo's. External agents are the target interaction layer. Retire embedded Ask DPG chat, voice, transcription and agreement drafting after external replacements are accepted. Retain reviewed receipt/invoice and timesheet extraction; expand material classification, vendor purchasing units and unit cost extraction with review. Keep paid gateway restricted to approved extraction workflows and enable no paid features by default.
- Hosted Auth/MFA, scoped runtime, actual client discovery/execution/revocation and permission tests remain necessary. Durable OAuth currently supports my_work_summary only, not full persistent executive access. No live credential issuance or activation until hosted acceptance.
