# Independent foundation cleanup — candidate

Separate branch from stable main (b8815ec), not the pending estimating branch. Preserve original client project and current running deployment; no history rewrite.

## Removed or replaced
- 30 editor workspace metadata files under .lovable; preserved in original repository and Git history.
- Obsolete editor Vite wrapper dependency, already unused by independent vite.config.ts.
- 118 package tarball URLs moved to the public npm registry. Exactly 896 remaining locked entries preserve their previous version, dependency metadata and integrity hash. Manifest/lock root name aligned with dpg-os. A frozen install may reject orphaned entries or unavailable/mismatched upstream tarballs: validate with Bun and regenerate only with a reviewed diff if necessary.
- Editor telemetry removed from root error boundary; ordinary error logging, retry/home UX and server error capture retained.
- Old synchronization instructions and registry exceptions removed; 24-hour supply-chain guard retained. Local Supabase CLI identifier decoupled from legacy project. Existing migration filenames/checksums untouched; remote linking requires explicit independent project ref.
- Added repository-level foundation guard and isolated CI workflow. Static transformation checked before commit: 118 exact package paths, surviving package versions/metadata/hashes unchanged, manifest/lock maps equal, no vendor package/cache string remains in lock. No dependency install, browser test or build has run in this session.

## Retained until replacement and acceptance
- AI gateway in src/lib/assistant/gateway.server.ts, request headers in run-id.ts, voice relay, chat/transcription and media tagging paths. Receipt/timesheet extraction also calls gateway. Deleting these blindly would break imported server functions. Replace extraction with a narrowly scoped independently configured provider; retain default-off usage gates; retire embedded assistant/voice separately with route/UI/import checks. No provider configuration or paid calls made.
- Existing database migration 0065_lovable_cloud_owner_bridge.sql and cloud-owner checks that support current staging pilot. Preserve until compatible migration is tested; do not rename or replay applied migrations.
- Historical architecture/release docs; review for obsolete instructions. Retain ordinary Supabase, TanStack, React, Nitro, shared financial/workforce modules and UI.
- Further static search of all runtime code/assets, external URL references, legacy routes and Vercel env key names is required. Guard checks build/editor boundary only, not complete vendor independence. No historical secret audit performed.

## Acceptance before merge
Foundation guard, frozen install, full typecheck/tests/build, isolated preview using independent staging configuration. Confirm auth, website, CRM, estimating, proposals, workforce, receipt/manual intake and Muse/Dots bootstrap/read access. Verify no unexpected provider network calls. Keep current agent origin and credentials unchanged. No automatic promotion or production migration. Once accepted, merge cleanup into main and merge main into pending development without rewriting history.
