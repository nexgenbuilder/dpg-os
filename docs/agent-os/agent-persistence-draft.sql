-- DESIGN CANDIDATE ONLY: not an applied migration. Do not expose this schema
-- to the Data API. Provision a least-privilege metadata-only backend DB role
-- separately after staging validation; no grants to agent or employee clients.
begin;
create schema dpg_agent_private;
revoke all on schema dpg_agent_private from public, anon, authenticated;
create table dpg_agent_private.connections (
  id uuid primary key,
  employee_id uuid not null,
  provider text not null check (provider in ('muse','dots','claude','other')),
  label text not null check (char_length(label) between 1 and 100),
  scopes text[] not null check (cardinality(scopes) > 0),
  status text not null check (status in ('active','suspended','revoked')),
  revision integer not null default 1 check (revision > 0),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index on dpg_agent_private.connections (employee_id);
create table dpg_agent_private.credentials (
  id uuid primary key,
  connection_id uuid not null references dpg_agent_private.connections(id),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create unique index one_unrevoked_credential_per_connection
  on dpg_agent_private.credentials(connection_id) where revoked_at is null;
create table dpg_agent_private.execution_events (
  id bigint generated always as identity primary key,
  execution_id uuid not null,
  connection_id uuid not null references dpg_agent_private.connections(id),
  employee_id uuid not null,
  operation text not null,
  phase text not null check (phase in ('started','completed','failed')),
  created_at timestamptz not null default now(),
  unique(execution_id, phase)
);
alter table dpg_agent_private.connections enable row level security;
alter table dpg_agent_private.credentials enable row level security;
alter table dpg_agent_private.execution_events enable row level security;
revoke all on all tables in schema dpg_agent_private from public, anon, authenticated;
revoke all on all sequences in schema dpg_agent_private from public, anon, authenticated;
-- Intentionally no RLS policies or backend grants yet. Design least-privilege
-- role and policies, test transaction semantics and enforce append-only audit.
-- Employee IDs intentionally preserved as historical identifiers, not cascading
-- from auth.users; runtime lookup must deny missing or disabled accounts.
commit;
