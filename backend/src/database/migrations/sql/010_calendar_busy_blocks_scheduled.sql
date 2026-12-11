-- Allow locally scheduled handoff/follow-up blocks alongside Google/Microsoft free-busy cache.
alter table calendar_busy_blocks drop constraint if exists calendar_busy_blocks_provider_check;
alter table calendar_busy_blocks
  add constraint calendar_busy_blocks_provider_check check (provider in ('google', 'microsoft', 'scheduled'));

-- Backfill existing booked handoffs so they block the assignee's calendar.
insert into calendar_busy_blocks (user_id, entity_id, provider, starts_at, ends_at)
select h.user_id, h.entity_id, 'scheduled', h.booked_slot, h.booked_slot + interval '30 minutes'
from handoffs h
where h.status = 'booked'
  and h.user_id is not null
  and h.booked_slot is not null
  and not exists (
    select 1 from calendar_busy_blocks cb
    where cb.user_id = h.user_id
      and cb.provider = 'scheduled'
      and cb.starts_at = h.booked_slot
  );
