# Sprint 04 — DPG Agent Center

Separate DPG-only implementation. Ask DPG remains available.

## Implemented
- Owner-only portal page /os/agents, navigation entry, provider selection, scope editor, explicit consent, credential expiry selection, real backend-backed connection and activity views, available tool directory, connection authorization/rotation/revocation actions, one-time credential reveal/copy/dismiss.
- Server-side human-only management handler, origin checks, authenticated owner session, authoritative session verifier, separate recent-human-confirmation dependency, strict request schemas, sanitized errors, no-store responses.
- Private metadata reader filters by authenticated employee and returns no digest or encrypted token. Runtime factory includes management handler.
- UI is intentionally unavailable if backend is not configured. No sample activity or fake connected status.

## Release gates
- Finish Sprint 03 staging verification before enabling Sprint 04. Build regenerates TanStack route tree (do not manually edit generated file). No live HTTP routes registered yet; wire operator/MCP/admin handlers in staging only when dependencies and auth controls pass.
- Review actual Supabase session settings, configure narrow session verification and trusted pre-auth rate limits; configure and test metadata-only database role, encryption key storage, explicit reviewed operations, and recent human step-up verification. Verify provider-specific bearer/OAuth support. No fake authorization implementations.
- Full typecheck, regression tests and build; render and exercise Agent Center on staging, verify no token in logs/storage, verify cross-owner denial, revocation, rotation, errors and empty states. Test desktop/mobile.
- Initial pilot is owner-only read-only and 15-minute delegation; long-lived consent, team/admin views, agent action requests and write execution require further implementation. No real connection has been created.
