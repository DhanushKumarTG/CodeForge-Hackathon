-- Add-on to 007_oauth.sql: store the extra fields returned by the provider profile
-- (avatar picture, locale, given/family name, verified email). Safe to re-run.
alter table oauth_connections
  add column if not exists profile_json jsonb not null default '{}'::jsonb;
