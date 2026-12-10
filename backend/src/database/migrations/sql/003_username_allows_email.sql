-- Usernames may now be an email address, for example "owner@company.com".
alter table users drop constraint if exists users_username_check;
alter table users add constraint users_username_check
  check (username ~ '^[a-zA-Z0-9._@+-]{3,60}$');
