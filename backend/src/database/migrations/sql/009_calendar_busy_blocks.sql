-- Cache of free/busy intervals fetched from a user's connected calendar, so the hot
-- handoff path never has to call the provider. Refreshed on demand / by a periodic sync.
create table calendar_busy_blocks (
  id         bigserial primary key,
  user_id    uuid not null references users(id) on delete cascade,
  entity_id  uuid not null references entities(id) on delete cascade,
  provider   text not null check (provider in ('google', 'microsoft')),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  fetched_at timestamptz not null default now()
);
create index calendar_busy_user_window_idx on calendar_busy_blocks (user_id, starts_at, ends_at);
create index calendar_busy_entity_idx on calendar_busy_blocks (entity_id, user_id);

alter table oauth_connections
  add column if not exists calendar_synced_at timestamptz;
