-- MetaMate schema, version 1.
-- Every business table carries entity_id so one deployment serves many subscribing companies.

create table entities (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name               text not null,
  website            text,
  industry           text,
  plan               text not null default 'team' check (plan in ('starter', 'team', 'business')),
  seats_limit        integer not null default 20 check (seats_limit > 0),
  demo_minutes_limit integer not null default 500 check (demo_minutes_limit > 0),
  timezone           text not null default 'Asia/Kolkata',
  work_start         time not null default '09:00',
  work_end           time not null default '18:00',
  default_language   text not null default 'English',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table roles (
  id              uuid primary key default gen_random_uuid(),
  entity_id       uuid not null references entities(id) on delete cascade,
  key             text not null check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name            text not null,
  responsibility  text not null default '',
  topics          text[] not null default '{}',
  can_join_calls  boolean not null default false,
  permissions     text[] not null default '{}',
  is_builtin      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (entity_id, key)
);

create table users (
  id                uuid primary key default gen_random_uuid(),
  entity_id         uuid not null references entities(id) on delete cascade,
  full_name         text not null,
  username          text not null check (username ~ '^[a-zA-Z0-9._-]{3,40}$'),
  email             text not null,
  mobile            text check (mobile is null or mobile ~ '^\+[1-9][0-9]{7,14}$'),
  department        text,
  timezone          text not null default 'Asia/Kolkata',
  work_start        time not null default '09:00',
  work_end          time not null default '18:00',
  languages         text[] not null default '{English}',
  status            text not null default 'active' check (status in ('active', 'inactive')),
  availability      text not null default 'free' check (availability in ('free', 'busy', 'away')),
  availability_note text,
  password_hash     text not null,
  last_login_at     timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index users_entity_username_uq on users (entity_id, lower(username));
create unique index users_entity_email_uq on users (entity_id, lower(email));
create index users_entity_status_idx on users (entity_id, status);

create table user_roles (
  user_id    uuid not null references users(id) on delete cascade,
  role_id    uuid not null references roles(id) on delete restrict,
  priority   integer not null default 100,
  primary key (user_id, role_id)
);
create index user_roles_role_idx on user_roles (role_id);

create table products (
  id               uuid primary key default gen_random_uuid(),
  entity_id        uuid not null references entities(id) on delete cascade,
  name             text not null,
  url              text not null,
  demo_username    text,
  demo_secret_enc  text,
  allowed_domains  text[] not null default '{}',
  page_limit       integer not null default 15 check (page_limit between 1 and 200),
  status           text not null default 'draft' check (status in ('draft', 'learning', 'review', 'approved', 'failed')),
  learn_progress   jsonb not null default '{"stage":0,"stages":[]}',
  product_map      jsonb not null default '{}',
  learned_at       timestamptz,
  approved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index products_entity_idx on products (entity_id);

create table product_routes (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  name        text not null,
  persona     text not null default 'general',
  steps       jsonb not null default '[]',
  status      text not null default 'passed' check (status in ('passed', 'failed', 'avoid')),
  note        text
);
create index product_routes_product_idx on product_routes (product_id);

create table routing_rules (
  id              uuid primary key default gen_random_uuid(),
  entity_id       uuid not null references entities(id) on delete cascade,
  topic           text not null check (topic in ('pricing', 'integrations', 'missing_feature', 'existing_account', 'security', 'custom_setup')),
  role_id         uuid not null references roles(id) on delete restrict,
  backup_role_id  uuid references roles(id) on delete set null,
  always_human    boolean not null default false,
  unique (entity_id, topic)
);

create table demo_requests (
  id                uuid primary key default gen_random_uuid(),
  entity_id         uuid not null references entities(id) on delete cascade,
  product_id        uuid not null references products(id) on delete cascade,
  prospect_name     text not null,
  prospect_email    text not null,
  prospect_company  text,
  goal              text,
  mode              text not null check (mode in ('solo', 'team')),
  token             text not null unique,
  expires_at        timestamptz not null,
  created_at        timestamptz not null default now()
);
create index demo_requests_entity_idx on demo_requests (entity_id, created_at desc);

create table calls (
  id                  uuid primary key default gen_random_uuid(),
  entity_id           uuid not null references entities(id) on delete cascade,
  request_id          uuid references demo_requests(id) on delete set null,
  product_id          uuid not null references products(id) on delete cascade,
  prospect_name       text not null,
  prospect_email      text not null,
  prospect_company    text,
  goal                text,
  mode                text not null check (mode in ('solo', 'team')),
  status              text not null default 'lobby' check (status in ('lobby', 'live', 'ended')),
  ai_notice_accepted  boolean not null default false,
  started_at          timestamptz,
  ended_at            timestamptz,
  duration_sec        integer,
  summary             text,
  next_step           text,
  next_owner_id       uuid references users(id) on delete set null,
  rating              smallint check (rating is null or rating in (-1, 1)),
  is_sample           boolean not null default false,
  created_at          timestamptz not null default now()
);
create index calls_entity_created_idx on calls (entity_id, created_at desc);
create index calls_status_idx on calls (entity_id, status);

create table call_events (
  id        bigserial primary key,
  call_id   uuid not null references calls(id) on delete cascade,
  at_sec    integer not null default 0 check (at_sec >= 0),
  type      text not null check (type in ('agent_said', 'prospect_said', 'teammate_said', 'action', 'question', 'confusion', 'feature_gap', 'handoff', 'note')),
  topic     text,
  screen    text,
  body      text not null,
  meta      jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index call_events_call_idx on call_events (call_id, id);
create index call_events_type_idx on call_events (type);

create table handoffs (
  id            uuid primary key default gen_random_uuid(),
  call_id       uuid not null references calls(id) on delete cascade,
  entity_id     uuid not null references entities(id) on delete cascade,
  topic         text not null,
  role_id       uuid references roles(id) on delete set null,
  user_id       uuid references users(id) on delete set null,
  status        text not null default 'invited' check (status in ('invited', 'joined', 'declined', 'no_answer', 'booked', 'completed')),
  attempt       integer not null default 1,
  brief         jsonb not null default '{}',
  invited_at    timestamptz not null default now(),
  responded_at  timestamptz,
  booked_slot   timestamptz
);
create index handoffs_user_status_idx on handoffs (user_id, status);
create index handoffs_call_idx on handoffs (call_id);

create table tickets (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities(id) on delete cascade,
  title       text not null,
  body        text not null default '',
  source      jsonb not null default '{}',
  status      text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_by  uuid references users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index tickets_entity_idx on tickets (entity_id, created_at desc);

create table audit_log (
  id           bigserial primary key,
  entity_id    uuid references entities(id) on delete cascade,
  actor_id     uuid references users(id) on delete set null,
  action       text not null,
  target_type  text,
  target_id    text,
  meta         jsonb not null default '{}',
  at           timestamptz not null default now()
);
create index audit_entity_at_idx on audit_log (entity_id, at desc);

-- Keep updated_at honest without relying on every query to set it.
create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger entities_updated before update on entities for each row execute function set_updated_at();
create trigger roles_updated    before update on roles    for each row execute function set_updated_at();
create trigger users_updated    before update on users    for each row execute function set_updated_at();
create trigger products_updated before update on products for each row execute function set_updated_at();
