# Lovable owner pilot and executive briefing

This runbook supersedes the Sprint 3–4 staging setup. Agent Center runs at `/os/agents` in the existing Lovable application. The pilot uses the original Supabase project's Auth sessions and employee-scoped business queries. It has three operating states.

| State | What an authorized client can do |
| --- | --- |
| Default | All four pilot endpoints return 503. The platform can serve the rest of DPG without pilot secrets or a metadata connection. |
| Owner pilot | The designated active owner can manage connections with recent sign-in and MFA. An authorized agent credential can discover its scoped tools through `GET /api/agent/v1/tools`. MCP and Operator execution return 503. |
| Verified external reads | A compatible client can use MCP Streamable HTTP at `/api/mcp` or the Operator execute endpoint. Each read requires current owner, credential, session, delegation, budget and allowlist checks. External writes remain unavailable. |

## Manual database and Cloud setup

1. In Lovable, confirm the original DPG project reference, the HTTPS application origin, the journal through migration 0022, and availability of a restore point. Inspect any pre-existing `dpg_agent_private` schema or `dpg_agent_metadata` role before applying anything. Unexpected existing objects cause migration failure and require reconciliation.
2. Apply only pending entries via the project's normal Drizzle migration workflow with its existing `LOVABLE_DB_MIGRATION_URL`. Migration 0023 creates five private tables, constraints, RLS, column-limited grants and the non-login metadata role. Migration 0024 grants read access to specific Auth user/session columns and existing user-role columns, and adds a role-specific owner lookup policy. The drafts in this directory are historical. Keep the private schema outside the Data API's exposed schemas.
3. Have a database administrator provision a dedicated `dpg_agent_runtime` login with INHERIT and membership in `dpg_agent_metadata`. It needs CONNECT to the original database. Generate its password in the secret manager. Review inherited and PUBLIC privileges, functions executable by PUBLIC, and existing Auth RLS with that login. Confirm it cannot modify business or Auth records, read unrelated CRM data or update audit events. The migration runner needs permission to create roles and grant the narrow Auth column privileges. If Lovable reserves these privileges, have its administrator review and apply the grants. Keep Auth RLS enabled.
4. Enable TOTP enrollment and verification for the Supabase project if needed. Confirm the session time-box and inactivity settings, sign-out semantics, existing employee roles and normal CRM sign-in. Obtain authorization for a designated pilot identity before testing on the hosted platform.
5. In Lovable Cloud, set the following **server runtime** variables. Supply secrets through the platform's secret manager. Confirm the generated Nitro runtime can access them and can reach the direct Supabase host with verified TLS. A successful local build does not establish managed-network access. The database URL and encryption key must never enter Vite client variables, browser telemetry, logs or source control.

| Variable | Value |
| --- | --- |
| `DPG_AGENT_PILOT_MODE` | Set to `owner-pilot` only when ready for owner setup. An absent value disables the pilot. |
| `DPG_AGENT_PROJECT_REF` | The original Supabase project reference. The existing `SUPABASE_URL` must match its canonical HTTPS URL. |
| `SUPABASE_PUBLISHABLE_KEY` | Existing publishable key or legacy anon key for this project. |
| `DPG_AGENT_ORIGIN` | Exact Lovable or custom HTTPS origin used by the owner and clients, without a trailing slash. |
| `DPG_AGENT_OWNER_ID` | Existing Auth user UUID of the authorized pilot owner. The server also checks the current `owner_admin` role and account status. |
| `DPG_AGENT_METADATA_DATABASE_URL` | Dedicated `postgresql://dpg_agent_runtime:<encoded-password>@db.<ref>.supabase.co:5432/postgres` direct connection. The driver enforces certificate verification. |
| `DPG_AGENT_ENCRYPTION_KEY` | 32 cryptographically random bytes encoded as 64 hex characters. Use the same secret across replicas. |
| `DPG_AGENT_REVIEWED_TOOLS` | Comma-separated approved subset of `business_snapshot,sales_pipeline,project_financials`. Start with the tools whose fields, scopes and query behavior have been reviewed on DPG. |
| `DPG_AGENT_EXTERNAL_READS` | Leave unset through hosted authorization verification. The explicit value `authorization-verified` unlocks external read execution after approval. |

Restart the Lovable runtime after configuration changes so each replica picks up the same configuration. Configure trusted perimeter throttling and credential/header redaction. The aggregate per-process brake and the database's per-connection 60/minute budget serve different purposes. Arrange retention for execution events, stale request buckets and expired delegations. Rotating the encryption key invalidates existing encrypted grants and requires fresh owner authorization.

## Hosted acceptance before enabling external reads

Use an explicitly authorized synthetic owner and labeled synthetic records. Capture statuses, tool names and audit IDs only.

1. With the pilot off, verify all four paths return `PILOT_DISABLED`. Switch on owner setup only. Confirm a different owner and an ordinary employee cannot read the management snapshot. Verify a fresh designated owner can read it at AAL1 but cannot create or rotate a credential until completing TOTP. Verify a session older than 15 minutes must sign in again.
2. With authorization to issue a synthetic credential, select a provider, minimum scopes and an expiry. Save the one-time reveal securely. Use **Authorize session**, then **Test discovery**. Verify only reviewed, granted tools appear. Initial credential lifetime can be 1–30 days. Employee delegation lasts at most 15 minutes and requires fresh consent to renew. A successful discovery check proves credential and delegation validation at that instant.
3. Check MCP and Operator execute still return `EXTERNAL_READS_DISABLED`. Recheck discovery after rotation, before reauthorization, after revoke, after sign-out and after role removal. Verify private grants, external logs and normal employee workflows on the actual platform. Inspect database advisor results and confirm the designated role cannot exceed the intended access.
4. Once the platform owner has reviewed that evidence and approved synthetic execution, set the external-read switch and restart. Discover tools from the chosen client's secure bearer settings. Compare one synthetic read against the same employee's CRM view and its audit events. Confirm a write is denied. Record actual client compatibility before authorizing Dave's connection. This pilot uses a bearer credential and interactive delegation. It cannot yet run unattended daily briefings after delegation expires.
5. To pause execution, clear the external-read switch and restart all replicas. To disable the entire pilot, clear the pilot mode and restart. Existing metadata remains available for audit. Revoke individual connections before shutdown when permanent invalidation is required.

## Dave's executive capability pack

Use the following instructions in a compatible client after approval. The pack operates on employee-visible data and does not require a model subscription from DPG.

> For my daily briefing, discover my available tools. Run business_snapshot with an empty object and summarize open pipeline value, active projects, outstanding invoices, overdue tasks and the highest-priority attention items. Use sales_pipeline with an empty object to explain stage concentrations or quiet opportunities. For a specific project, call project_financials with its name or project code in the project field. Ask me to resolve ambiguous matches. Separate forecast profit from cash collected. Report unavailable reads explicitly and preserve the response's reporting scope. Use existing DPG record links for follow-up.

The fixture suite checks a 501-opportunity pipeline, issued versus draft invoices, collected and outstanding amounts, and a named project's financials. It uses shared application calculations. Scheduled delivery, team identities and approval-gated actions require separate work.

## Independent capability development

Sprints 6–12 can use the same synthetic contract and operation tests before hosted connectivity is available. Estimating can exercise versioned scopes and price provenance. Construction and finance can compare approved changes, committed costs and payment totals to the shared engine. Communications can test owner-visible history and follow-ups. Team packs and handoffs need role- and record-specific negative fixtures. Proactive briefings need deduplication, delivery consent and a separately approved unattended authorization model. Each addition needs its own review before entering an external allowlist.

## Local validation on 4 December 2026

The feature branch started at merge `b22d23da62af1e717fb95af76a1251ed2060792a`. The final application build, TypeScript check and 263 regression tests across 33 files passed. The tests cover both execution gates, the designated owner, AAL1 management denial, credential lifecycle, all three executive reads and request-scoped database cleanup.

On disposable PostgreSQL 17.12, the Drizzle migrator applied 0023 and 0024, then ran a second time. The journal contained two entries and an existing synthetic CRM row retained its value. A dedicated TLS login exercised the private infrastructure, concurrent credential rotation, session expiry, bans and role removal. A synthetic MCP SDK client discovered and called a read and received a denial for a write.

Chromium exercised the running Agent Center with local synthetic HTTP responses for authenticator enrollment and verification, failed and successful credential discovery, creation, authorization, rotation, revocation and credential dismissal. Layout checks covered widths from 320 to 1440 pixels. Hosted Auth, managed TLS connectivity, target database privileges and Dave's chosen client still need the acceptance checks above.

## Auth RLS and activation correction

Apply additive migration 0025 after 0023 and 0024. Supabase Auth's upstream migration 20240612123726 enables RLS on both users and sessions. Column grants alone cannot make the verified rows visible. Have the managed Auth table owner or its authorized administrator install the two SELECT policies in 0025 if the Lovable migrator lacks policy ownership. A SELECT grant option alone cannot create a policy. Check pg_class.relrowsecurity and pg_policies for both Auth tables and inspect inherited roles and other applicable policies before activation. Keep Auth RLS enabled. [Supabase Auth migration](https://github.com/supabase/auth/blob/master/migrations/20240612123726_enable_rls_update_grants.up.sql)

The private singleton starts empty. After authorization, a database administrator inserts the designated employee UUID into dpg_agent_private.pilot_owner(employee_id). Use the same UUID as DPG_AGENT_OWNER_ID. The runtime has column-level read access to this selector and cannot edit it. Migration 0025 adds SELECT(id,is_active) on profiles and role-specific owner lookup policies. Missing or inactive profiles, role removal, deleted/banned users and expired sessions deny pilot access. Check the designated login directly with synthetic identities before enabling external reads. Retain the Cloud secrets, private schema, MFA and network requirements above and leave DPG_AGENT_EXTERNAL_READS unset during acceptance.

Executive reports count recorded cash separately from invoice allocations. Each issued invoice contributes its positive unpaid ledger balance, including a balance on a status-marked paid invoice if receipts do not support it. Excess receipts on one invoice, unallocated deposits and payments against draft or void invoices do not offset another balance. Project receipts follow the invoice's project when allocated and the payment's project for unallocated cash. Invoice attention uses the remaining balance and earliest due date. Overdue open tasks take precedence, with priority then due date determining their order.

Correction verification used synthetic data. All 264 regression tests, the full build and TypeScript check passed. Native PostgreSQL 17.12 applied journal entries 0023–0025 twice, recorded each once, and preserved a pre-existing CRM fixture. The native TLS login exercised owner binding, profile disablement, session expiry, role removal and credential lifecycle. Hosted Auth ownership and grants still require operator verification.
