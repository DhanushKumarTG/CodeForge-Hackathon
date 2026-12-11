-- Link LiveKit meeting rooms to the same CallEngine session the Presenter uses.
alter table meeting_sessions
  add column if not exists call_id uuid references calls(id) on delete set null;

create index if not exists meeting_sessions_call_idx on meeting_sessions (call_id);
