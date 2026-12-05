# Bootstrap implementation status — December 5, 2026

Source: Agent Bootstrap Protocol and Live Agent Pack v1.0; Agent-First Platform Infrastructure; Fast Bootstrap + Safe-Zone Addendum (all Dec 5). The uploaded specifications govern the intended architecture. This status note records the first implementation slice, not full conformance.

## Implemented on the independent staging branch

- GET /api/agent/v1/bootstrap, /agent-pack, /context and /health require the existing operator credential and current owner grant.
- Bootstrap advertises the exact MCP transport, protocol version, permission-filtered live tools, input schemas, rules, version hash, route inventory and an audited business snapshot when the key has the complete required scopes. Narrow keys receive an explicit unavailable snapshot status rather than broader data.
- The generated pack is derived from the same registry. No static URLs, keys or credentials are embedded. The configured staging origin is reported as test_host; no canonical production host is claimed.
- Seed data is explicitly labeled in discovery and owner-rehearsal execution envelopes.
- The Agent Center provides a bootstrap URL copy action.
- Existing POST /api/agent/v1/execute is retained and advertised as a compatibility transport. MCP is the preferred invocation pattern. Removing the existing route requires a deliberate version/deprecation transition.
- MCP initialization instructions state the actual owner-rehearsal rules and advertised limitations. The protocol mismatch error names the supported header value.
- Regression tests exercise scoped registry parity, missing/malformed/revoked keys, and narrow-key snapshot isolation.

## Pending conformance

- Full safe-zone write parity, employee enrollment and role-aware individual context. The current owner rehearsal implements two explicitly scoped draft writes only; no approval bypass for external sends, money movement, irreversible actions or credential administration.
- Stable production address, deployment-time reachability tests, and end-to-end external agent acceptance.
- Exact per-person display name and assignments, scoped summaries for narrow roles, stable cursor/change feed, event subscriptions, collaboration and persistent assignments.
- Session support, measured latency budgets, cache invalidation, list totals and per-record portal paths.
- Complete error taxonomy, transactional write/audit linkage, immutable external approval payload binding, and portability validation against a second workspace.

The 2-second bootstrap target and 60-second fresh-agent orientation test are not measured passes. This slice does not authorize a production deployment or broader credentials.
