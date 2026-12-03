# Sprint 03 — Operator transport / Sprint 02 delegation follow-up

DPG only. No Studio integration.

## Increment
- Connection-bound AES-256-GCM encrypted access grants, maximum 15 minutes, no refresh token stored or given to providers. Explicit human consent required. Each grant is bound to employee, connection, auth session and expiration. Revalidate getUser, current roles and authoritative active session before use and again before releasing read results. Existing role lookup now fails closed on DB error.
- Read-only HTTP transport implementation for GET /api/agent/v1/tools and POST /api/agent/v1/execute. Strict request shape, bounded streaming request body, no-store responses, sanitized errors, injected trusted pre-auth limiter. No registered public route yet.
- The first pilot is intentionally interactive and short-lived; a 30-day opaque connection credential alone does not grant ongoing access. Durable unattended OAuth/session renewal requires a separate consent, session revocation and storage design.

## Deployment gates
- Implement the actual DelegationStore (encrypted data at rest, atomic revision check, expiry cleanup), independently provision and test a narrow active-auth-session checker, and validate real Supabase behavior. No fake true implementation.
- Implement owner-only consent UI and human-session route, same-origin/step-up checks, and safe encryption key provisioning/rotation. Do not give provider the employee JWT or refresh token.
- Wire private metadata driver, staging schema and edge rate limiting. Full test/build/typecheck with bun.lock. Existing registry metadata is not a reviewed production allowlist. Audit query coverage and permissions before adding any tool.
- HTTP handler is not MCP; JSON Schema discovery and standards-compliant MCP adapter are next. No external write action route.
- Supabase references: https://supabase.com/docs/guides/auth/sessions and https://supabase.com/docs/reference/javascript/auth-getuser.
