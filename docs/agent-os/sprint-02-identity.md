# Sprint 02 — DPG agent identity (increment 1)

DPG only. No Studio dependencies or shared infrastructure.

## Implemented on branch
- Opaque DPG credentials use random 256-bit secrets and unique IDs, stored as SHA-256 digests only.
- Independent connection identity, provider, human owner, explicit scopes, status, expiry and revision.
- Initial pilot is active owner_admin only, read-only, maximum 30-day credential/connection lifetime. These are conservative defaults for Dave's initial test, not the final team policy.
- Provision/rotate/revoke primitives with a transactional persistence contract. No raw credentials retained or logged.
- Authentication re-reads connection and employee status/role, then requires a separate verified RLS-scoped employee context. Never pass an agent token to Supabase as a JWT.
- Read discovery and execution wrappers, audit sink dependency, and synthetic tests.
- Existing external write operations remain unavailable; existing Ask DPG approval flow is unchanged.

## Required next
1. Implement and test actual private persistence, atomic CAS rotation/revocation, append-only audit, rate limits and administrative human-session routes. Schema candidate in agent-persistence-draft.sql is intentionally NOT a migration.
2. Decide delegated employee-session architecture using supported Supabase Auth and RLS, including refresh/revocation and a check that the effective DB identity matches the connection owner. No admin bypass, raw employee password, or handing a broad Supabase JWT to an agent.
3. Verify each read scope against actual queries, RLS, roles and sensitive fields; allowlist only fully reviewed tools. Test revoked/suspended connections and role removal against the deployed data path. Existing reads must be reviewed for query errors and record truncation.
4. Implement immutable action payloads, human-only approvals, atomic write/audit execution and retry/idempotency before any external writes.
5. Validate build/typecheck/tests on a dependency-installed runner; staging synthetic data and Dave's authorization before live connection. No credentials issued to real users yet.

Reference: https://supabase.com/docs/guides/api/securing-your-api and https://supabase.com/docs/guides/auth/jwts.
