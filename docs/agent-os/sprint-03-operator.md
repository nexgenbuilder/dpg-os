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

## Increment 2
- Encrypted delegation persistence now has a concrete parameterized PostgreSQL adapter and fifth private table candidate. Consent save locks the connection and checks current revision, ownership, expiry and status. Rotation/revocation delete the stored grant atomically; expiration is checked on lookup, and a cleanup function is available (not scheduled).
- Tool discovery now serializes the current read-only Zod schemas into strict JSON Schema objects, preserving required fields, primitive types, nullable enums and descriptions. Unsupported constructs fail closed. No external writes or unreviewed tools are exposed.
- Added PGlite fixtures for delegation consent, rotation/revocation and expiry, plus schema contract tests. Full dependency-installed validation remains pending.
- Authoritative auth.session verification remains a required dependency. Supabase documents that an auth.sessions row can remain after time-box/inactivity expiry; existence alone is not sufficient under every configuration. Verify actual project session settings and enforce them before live activation. No broad auth-schema grants are introduced.
- For unattended production agents, evaluate Supabase's native OAuth 2.1 MCP support with separate client-specific RLS and grants before committing to a refresh-token vault. References: https://supabase.com/docs/guides/auth/sessions and https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication. Feature availability, provider compatibility, and migration impact remain unverified for DPG.

## Increment 3 — protocol and runtime composition
- Implemented stateless JSON response subset of MCP Streamable HTTP (2025-11-25), initialize, ping, notifications/initialized, tools/list and tools/call with exact Origin allowlist, bounded JSON, authenticated requests, protocol negotiation, sanitized errors, read-only tool annotations. No SSE server, OAuth discovery/authorization, stateful MCP sessions or external writes. Custom bearer support must be verified for each provider; do not advertise universal MCP compatibility.
- A runtime composition factory connects the actual metadata store, delegation, rate budgets, reviewed registry, HTTP and MCP handlers. No public route or live config, and no default bypass of employee/session checks.
- Deployment gates remain: trusted metadata DB driver & role, real employee/active-session verifier, edge limiter, reviewed tool list, staging schema/advisors, dependency-installed regression suite, real MCP client interoperability. Reference: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports.
