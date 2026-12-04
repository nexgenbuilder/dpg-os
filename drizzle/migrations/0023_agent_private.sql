create schema dpg_agent_private;
--> statement-breakpoint
revoke all on schema dpg_agent_private from public, anon, authenticated;
--> statement-breakpoint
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
  check (expires_at > created_at),
  unique(id, employee_id)
);
--> statement-breakpoint
create index on dpg_agent_private.connections (employee_id);
--> statement-breakpoint
create table dpg_agent_private.credentials (
  id uuid primary key,
  connection_id uuid not null references dpg_agent_private.connections(id),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
--> statement-breakpoint
create unique index one_unrevoked_credential_per_connection
  on dpg_agent_private.credentials(connection_id) where revoked_at is null;
--> statement-breakpoint
create table dpg_agent_private.execution_events (
  id bigint generated always as identity primary key,
  execution_id uuid not null,
  connection_id uuid not null references dpg_agent_private.connections(id),
  employee_id uuid not null,
  operation text not null,
  phase text not null check (phase in ('started','completed','failed')),
  created_at timestamptz not null default now(),
  unique(execution_id, phase),
  foreign key (connection_id, employee_id) references dpg_agent_private.connections(id, employee_id)
);
--> statement-breakpoint
create unique index one_terminal_event_per_execution
  on dpg_agent_private.execution_events(execution_id) where phase in ('completed','failed');
--> statement-breakpoint
create index execution_events_connection_time
  on dpg_agent_private.execution_events(connection_id, created_at desc);
--> statement-breakpoint
create table dpg_agent_private.request_buckets (
  connection_id uuid not null references dpg_agent_private.connections(id),
  bucket_start timestamptz not null,
  request_count integer not null check (request_count between 1 and 60),
  primary key(connection_id, bucket_start)
);
--> statement-breakpoint
create table dpg_agent_private.delegations (
  connection_id uuid primary key,
  employee_id uuid not null,
  session_id uuid not null,
  connection_revision integer not null check(connection_revision > 0),
  ciphertext text not null check(char_length(ciphertext) between 39 and 23000),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  foreign key(connection_id, employee_id) references dpg_agent_private.connections(id, employee_id)
);
--> statement-breakpoint
create index delegation_expiry on dpg_agent_private.delegations(expires_at);
--> statement-breakpoint
alter table dpg_agent_private.delegations enable row level security;
--> statement-breakpoint
alter table dpg_agent_private.request_buckets enable row level security;
--> statement-breakpoint
alter table dpg_agent_private.connections enable row level security;
--> statement-breakpoint
alter table dpg_agent_private.credentials enable row level security;
--> statement-breakpoint
alter table dpg_agent_private.execution_events enable row level security;
--> statement-breakpoint
revoke all on all tables in schema dpg_agent_private from public, anon, authenticated;
--> statement-breakpoint
revoke all on all sequences in schema dpg_agent_private from public, anon, authenticated;
--> statement-breakpoint
create role dpg_agent_metadata nologin nosuperuser nocreatedb nocreaterole nobypassrls;
--> statement-breakpoint
grant usage on schema dpg_agent_private to dpg_agent_metadata;
--> statement-breakpoint
grant select, insert on dpg_agent_private.connections to dpg_agent_metadata;
--> statement-breakpoint
grant update(status, revision) on dpg_agent_private.connections to dpg_agent_metadata;
--> statement-breakpoint
grant select, insert on dpg_agent_private.credentials to dpg_agent_metadata;
--> statement-breakpoint
grant update(revoked_at) on dpg_agent_private.credentials to dpg_agent_metadata;
--> statement-breakpoint
grant select, insert on dpg_agent_private.execution_events to dpg_agent_metadata;
--> statement-breakpoint
grant usage, select on all sequences in schema dpg_agent_private to dpg_agent_metadata;
--> statement-breakpoint
grant select, insert on dpg_agent_private.request_buckets to dpg_agent_metadata;
--> statement-breakpoint
grant update(request_count) on dpg_agent_private.request_buckets to dpg_agent_metadata;
--> statement-breakpoint
grant select, insert, delete on dpg_agent_private.delegations to dpg_agent_metadata;
--> statement-breakpoint
grant update(session_id, connection_revision, ciphertext, expires_at, updated_at) on dpg_agent_private.delegations to dpg_agent_metadata;
--> statement-breakpoint
create policy metadata_delegations on dpg_agent_private.delegations
  for all to dpg_agent_metadata using (true) with check (true);
--> statement-breakpoint
create policy metadata_connections on dpg_agent_private.connections
  for all to dpg_agent_metadata using (true) with check (true);
--> statement-breakpoint
create policy metadata_credentials on dpg_agent_private.credentials
  for all to dpg_agent_metadata using (true) with check (true);
--> statement-breakpoint
create policy metadata_audit_read on dpg_agent_private.execution_events
  for select to dpg_agent_metadata using (true);
--> statement-breakpoint
create policy metadata_audit_insert on dpg_agent_private.execution_events
  for insert to dpg_agent_metadata with check (true);
--> statement-breakpoint
create policy metadata_request_buckets on dpg_agent_private.request_buckets
  for all to dpg_agent_metadata using (true) with check (true);
