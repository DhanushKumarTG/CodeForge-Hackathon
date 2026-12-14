-- Personal calendar: each user's own meetings and blocked time. The demo agent reads these (plus the
-- user's linked Google free/busy) to decide whether a representative can join a call.
create table calendar_events (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  notes       text not null default '' check (char_length(notes) <= 2000),
  kind        text not null default 'meeting' check (kind in ('meeting', 'focus', 'block', 'demo_call')),
  source      text not null default 'manual' check (source in ('manual', 'handoff')),
  status      text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  call_id     uuid references calls(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '24 hours')
);
create index calendar_events_user_time_idx on calendar_events (user_id, starts_at, ends_at) where status = 'confirmed';
create index calendar_events_entity_idx on calendar_events (entity_id);
