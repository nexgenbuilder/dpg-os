# External Agent OS — acceptance and Codex handoff

Canonical integration: agent-os/external-agent-integration, PR #14. Base checkpoint 11c2211dab4c1d545da514b2f0cac82dc85098f1. Continue from the current branch head, not from main or the earlier recovery PRs. Read AGENTS.md and external-agent-integration.md first. Preserve manual business workflows. Do not merge, deploy, set verification flags, access live employee/customer data, provision paid resources or rotate production credentials without authorization.

## 1. Establish a reproducible baseline

- Fetch exact branch head; record SHA, runtime and package-manager versions. Inspect repository lockfile and bunfig; install locked dependencies with the repository's declared package manager (no dependency upgrades).
- Run package scripts typecheck, build, test. Record command, exit code and actual counts. Run standalone Node policy tests in scripts/agent-os/durable-authorization.test.mts and src/lib/agent-core/oauth-policy.test.mts, oauth-browser-navigation.test.mts. Do not substitute scratch-copy results for full branch results.
- Fix failures narrowly. Inspect test fixtures, actual schemas, role names, migration dependencies and source contracts before editing. Never weaken assertions to make a test pass. Check external-agent-gateway.test.ts, persistence.test.ts, external-task-migration.test.ts, platform-pilot.test.ts and all newly added OAuth/Operator/MCP tests.
- Review existing user-facing demo credential removal and any historical exposure. Document authorized credential rotation, session invalidation, deployed bundle remediation and history handling; do not print secrets or rewrite published history.

## 2. Disposable database acceptance

Use synthetic records, isolated disposable PostgreSQL/Supabase-compatible schema; never run these checks on the client database. Verify exact migration journal and real schema dependencies, apply pending 0026–0039 after existing baseline; run migration runner again to verify no duplicate application (not raw replay of CREATE statements). Verify native PostgreSQL role grants/RLS with actual runtime, anonymous and authenticated roles and no service-role bypass. Check 0037 constrained function ownership, private metadata grants, actual tasks columns, policies, audit inserts and transaction locks. Test direct SQL denial, cross-employee task isolation, session and enrollment changes, task approval immutability, rollback on failed audit, credential refresh and authorization-code concurrency, revocation while requests are in flight, scope narrowing, manual/OAuth audience separation, and no plaintext secrets. Review issued access scope ceiling and original issuance timestamps before broadening scopes beyond work.read.

## 3. Browser and transport acceptance

Use local/synthetic staging and a registered fixture OAuth client. Test signed-out start -> sign-in -> original request -> verified MFA -> explicit consent -> exact callback -> PKCE code exchange -> MCP discovery -> my_work_summary -> refresh -> continued access after human sign-out -> employee disconnect. Repeat with company disconnect. Test deny, expiry, wrong browser/session, missing MFA, bad origin, redirect substitution, wrong PKCE/client/resource, duplicate fields, replay, token expiry, concurrent renewals, rejected writes, removed registration, offboarding, no tools when disabled. Verify cookie isolation, no caching, no secrets in URLs other than one-time callback code/state, no token logging, actual audit/contact data, and Agent Center state. Confirm distributed pre-auth rate limit before enabling a hosted route. Test both manual Operator and renewable bearer MCP without breaking legacy pilot. Record actual supported protocol/client registration details; pre-registered public client profile is not proof of ChatGPT, Claude or Muse compatibility.

## 4. Release decision

Provide an evidence table: command/test, environment, result, blocker, commit. Only mark acceptance passed with real evidence. Leave every production gate off. Request authorized staging/provider onboarding only once prerequisites are met. Next implement broader reviewed business operations and approved writes, then retire embedded AI without disrupting manual workflows. Follow the existing roadmap and post-agent receipt/payroll backlog; do not pivot back to Ask DPG.

Current environment evidence: 10 isolated policy/navigation cases passed on scratch copies, direct GitHub checkout DNS failed, no Bun or native PostgreSQL executable. No full application, migration or provider acceptance claimed.
