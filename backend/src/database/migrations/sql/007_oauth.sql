-- Generalized OAuth support. One row per (user, provider, purpose):
--   purpose = 'identity' : the provider account a user signed up / signed in with
--   purpose = 'calendar': the grant used to read free/busy from the user's calendar
-- Tokens are encrypted at rest with SECRETS_KEY (see common/crypto.ts).
create table oauth_connections (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references users(id) on delete cascade,
  entity_id         uuid not null references entities(id) on delete cascade,
  provider          text not null check (provider in ('google', 'microsoft')),
  purpose           text not null check (purpose in ('identity', 'calendar')),
  provider_user_id  text not null,
  email             text not null,
  access_token_enc  text not null,
  refresh_token_enc text,
  token_expires_at  timestamptz,
  scope             text not null default '',
  -- Extra profile fields returned by the provider (picture, locale, verified email, ...).
  profile_json      jsonb not null default '{}'::jsonb,
  last_error        text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (user_id, provider, purpose)
);
create index oauth_connections_provider_user_idx on oauth_connections (provider, provider_user_id, purpose);
