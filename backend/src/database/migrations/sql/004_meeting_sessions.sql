create table meeting_sessions (
  id            uuid primary key default gen_random_uuid(),
  entity_id     uuid not null references entities(id) on delete cascade,
  product_id    uuid not null references products(id) on delete cascade,
  room_name     text not null unique,
  token_hash    text not null unique,
  token_enc     text not null,
  status        text not null default 'created' check (status in ('created', 'active', 'ended')),
  created_by    uuid references users(id) on delete set null,
  started_at    timestamptz,
  ended_at      timestamptz,
  created_at    timestamptz not null default now()
);

create index meeting_sessions_product_created_idx on meeting_sessions (product_id, created_at desc);
create index meeting_sessions_entity_created_idx on meeting_sessions (entity_id, created_at desc);
