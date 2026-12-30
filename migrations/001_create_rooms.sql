create table if not exists rooms (
  code text primary key,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists rooms_expires_at_idx on rooms (expires_at);

create table if not exists rate_limits (
  key text primary key,
  count integer not null,
  window_start timestamptz not null
);
