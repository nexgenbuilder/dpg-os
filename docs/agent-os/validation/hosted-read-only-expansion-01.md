# Hosted owner pilot expansion 01 — December 6, 2026 UTC

Application checkpoint f1f6441d4619d99a68ce98e7c09286a7ca525c1b: GitHub Actions run 47618225256 passed all three jobs, including 522 Vitest tests, strict typecheck, build and 23 native candidate groups. All 20 required relations checked present in dpg-agent-staging (PostgreSQL 17.12). The hosted journal is supabase_migrations.schema_migrations, not drizzle.__drizzle_migrations; do not replay the baseline blindly.

Applied one additive staging migration: 20261206063308 / dpg_owner_pilot_read_only_expansion_01. SQL is the exact concatenation, in this order, of the following source files at the accepted checkpoint. No business row, legacy function, role grant on tables, credential, connection, reviewed-tool configuration or stable deployment changed.

| SQL under docs/agent-os | Git blob | Hosted function | Catalog definition MD5 |
| --- | --- | --- | --- |
| find-estimate-rates.sql | 0e0aba82dc3121324d42e5e21b5cb8ed89ff8528 | find_estimate_rates | e5e80ac6f0dd532bd8652490c4f78d64 |
| workforce-period-source.sql | da968643c54954085eca44cf0ee4d5beb6bcedb7 | read_workforce_period_source | 3f119f30391e698cc61d4cd1c8f2b262 |
| workforce-schedule-preview.sql | dcff746cd1efb039c39b5b322979ee0312085f20 | read_workforce_schedule_source | e46e26362a5c2aff86484e3c57b2d1e5 |
| project-labor-source.sql | c0c6feb9dba632e92d809e473c209b1ed4ed8e86 | read_project_labor_source | a07ffce8d408b0f9b4cea75a567b810c |
| receipt-allocation-report.sql | 1eb0af6240c4c21dd964ded6fdefb259b815278e | read_posted_receipt_source | 531c23b97d2483caa529e6622e00be88 |
| expense-search.sql | be0991f3f25de3b3e5850748f4a2328f7d9a3ca8 | search_expenses | 8ee1593e9ba0431e37c1e99f96c1b688 |

Post-apply: 6/6 catalog definitions present in private schema, stable security-definer, metadata EXECUTE true, anon and authenticated EXECUTE false. Existing rehearsal_actor checks valid digest, expiry, nonrevocation, active connection, current revision owner grant, required scopes and verified cloud owner identity. 6/6 direct negative probes with a random nonexistent credential and dummy digest returned NULL. Active connection counts remained one Muse and one Dots. No real keys or business records retrieved. These are negative hosted probes and grant checks, not positive external-agent acceptance. Existing published stable origin is not altered by this migration.

Pending: verify preview build and owner-specific effective scopes; enable only these six read operations in a narrowly reviewed staging configuration after positive authorized smoke test, retaining all existing operations and the rollback alias. Do not broaden grants or fabricate an authenticated owner. An authorized external assistant must actually exercise the six operations through the hosted API/MCP before pilot acceptance. Estimating mutations, revision question trigger, proposal source, hours review, human save RPCs and production remain separate later release batches. Keep the original Lovable repository untouched.

Rollback if required: first remove only newly enabled tools from staging configuration and restore previous application deployment. Revoke EXECUTE on these six new signatures from metadata role if necessary; do not drop functions or alter existing grants blindly. Any schema rollback must be separately reviewed and journaled. 
