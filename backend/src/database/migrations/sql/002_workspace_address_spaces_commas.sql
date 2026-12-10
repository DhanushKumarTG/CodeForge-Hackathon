-- Company addresses may now contain spaces and commas, for example "Company A, Chennai".
alter table entities drop constraint if exists entities_slug_check;
alter table entities add constraint entities_slug_check
  check (slug ~ '^[a-z0-9][a-z0-9 ,-]{1,38}[a-z0-9]$');
