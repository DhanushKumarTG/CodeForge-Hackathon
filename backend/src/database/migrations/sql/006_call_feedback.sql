-- Feedback collected from the prospect (or teammate) right after a call ends.
-- One row per call; the call is the session the feedback belongs to. Kept in its own
-- table so the many optional answers do not clutter `calls` and so analysts can query
-- individual dimensions (star rating, narrative sound, speaking pace) later.
create table call_feedback (
  call_id           uuid primary key references calls(id) on delete cascade,
  stars             smallint not null check (stars between 1 and 5),
  -- How the agent's narrative/voice sounded to the listener.
  narrative_sound   text not null check (narrative_sound in ('natural', 'awkward', 'clear', 'hard_to_follow')),
  -- How the agent reacted to the visitor's phrases.
  phrase_reaction   text not null check (phrase_reaction in ('fast', 'slow', 'about_right')),
  would_recommend   boolean,
  -- One more lightweight signal, optional so it never blocks submitting.
  found_useful      boolean,
  comment           text,
  created_at        timestamptz not null default now()
);

create index call_feedback_stars_idx on call_feedback (stars);
