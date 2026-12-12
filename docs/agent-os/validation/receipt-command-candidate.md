# Owner receipt command candidate

On December 7, 2026 both Muse and Dots were verified active with all ten scopes, current grants and valid credential records. Execution events confirmed successful business_snapshot and read_operational_priorities for both, and sales_pipeline for Muse. No external draft acceptance recorded at inspection.

Add one finance.read owner-only metadata operation read_receipt_command, using migration 0062's existing query body under the fixed rehearsal_actor check rather than impersonating auth.uid(). No private review, source hash, storage path or OCR call. Queue counts cover all dates; activity uses 1–31 UTC dates; independent 50-record pages; report fails closed on malformed or duplicate data. No new scope required. Tests include direct native parity with the human command center, denied key/scope, bounds, paging, metadata privacy and schema/discovery checks.

Target catalog 32, existing deployed 31 unchanged. SQL candidate not applied and reviewed allowlist not expanded in this commit. Pending green CI and staged acceptance. Keep original Lovable repo and production untouched.
