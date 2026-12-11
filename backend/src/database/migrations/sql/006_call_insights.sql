-- Post-call Insights report written by the Insights agent. Stored as one JSON document per call.
alter table calls
  add column if not exists insights jsonb,
  add column if not exists insights_at timestamptz;
