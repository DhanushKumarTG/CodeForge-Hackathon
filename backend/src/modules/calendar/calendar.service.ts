import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AuthUser } from '../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { createEventSchema, updateEventSchema } from './calendar.dto';
import type { Interval, Schedule } from './calendar.types';
import { freeSlots, mergeIntervals, workWindows } from './slots';

type Row = Record<string, any>;
const MAX_DAYS = 62;

export interface EventView {
  id: string;
  title: string;
  notes: string;
  kind: string;
  source: string;
  status: string;
  startsAt: string;
  endsAt: string;
  callId: string | null;
}

const view = (r: Row): EventView => ({
  id: r.id,
  title: r.title,
  notes: r.notes,
  kind: r.kind,
  source: r.source,
  status: r.status,
  startsAt: new Date(r.starts_at).toISOString(),
  endsAt: new Date(r.ends_at).toISOString(),
  callId: r.call_id ?? null,
});

/**
 * MetaMate's internal calendar: each person's own meetings and blocked time. Availability is judged from
 * that person's own calendar only. Other people only ever see "busy" or "free", never titles.
 */
@Injectable()
export class CalendarService {
  private readonly log = new Logger(CalendarService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------ own events

  async list(me: AuthUser, from?: string, to?: string): Promise<EventView[]> {
    const { f, t } = this.range(from, to);
    const rows: Row[] = await this.ds.query(
      `select * from calendar_events where user_id = $1 and entity_id = $2 and status = 'confirmed'
         and starts_at < $4 and ends_at > $3 order by starts_at`,
      [me.id, me.entityId, f, t],
    );
    return rows.map(view);
  }

  async create(me: AuthUser, dto: z.infer<typeof createEventSchema>): Promise<EventView> {
    const s = new Date(dto.startsAt);
    const e = new Date(dto.endsAt);
    this.ordered(s, e);
    const row = await this.ds.transaction(async (m) => {
      await this.lock(m, me.id);
      await this.assertNoClash(m, me.id, s, e);
      const r: Row[] = await m.query(
        `insert into calendar_events (entity_id, user_id, title, notes, kind, starts_at, ends_at)
         values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [me.entityId, me.id, dto.title, dto.notes, dto.kind, s, e],
      );
      return r[0]!;
    });
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'calendar.event_created', targetType: 'calendar_event', targetId: row.id });
    return view(row);
  }

  async update(me: AuthUser, id: string, dto: z.infer<typeof updateEventSchema>): Promise<EventView> {
    const row = await this.ds.transaction(async (m) => {
      await this.lock(m, me.id);
      const cur: Row[] = await m.query(`select * from calendar_events where id = $1 and user_id = $2 and status = 'confirmed' for update`, [id, me.id]);
      if (!cur[0]) throw new NotFoundException('Event not found');
      if (cur[0].source === 'handoff') throw new ConflictException('Calls booked by MetaMate cannot be edited here');
      const s = dto.startsAt ? new Date(dto.startsAt) : new Date(cur[0].starts_at);
      const e = dto.endsAt ? new Date(dto.endsAt) : new Date(cur[0].ends_at);
      this.ordered(s, e);
      await this.assertNoClash(m, me.id, s, e, id);
      const r: Row[] = await m.query(
        `update calendar_events set title = $2, notes = $3, kind = $4, starts_at = $5, ends_at = $6, updated_at = now()
         where id = $1 returning *`,
        [id, dto.title ?? cur[0].title, dto.notes ?? cur[0].notes, dto.kind ?? cur[0].kind, s, e],
      );
      return r[0]!;
    });
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'calendar.event_updated', targetType: 'calendar_event', targetId: id });
    return view(row);
  }

  /** Cancelling keeps the row (for the audit trail) but frees the time. */
  async cancel(me: AuthUser, id: string): Promise<void> {
    const r: Row[] = await this.ds.query(
      `update calendar_events set status = 'cancelled', updated_at = now()
       where id = $1 and user_id = $2 and status = 'confirmed' returning id`,
      [id, me.id],
    );
    if (!(Array.isArray(r[0]) ? r[0][0] : r[0])) throw new NotFoundException('Event not found');
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'calendar.event_cancelled', targetType: 'calendar_event', targetId: id });
  }

  // ------------------------------------------------------------ availability

  /** Busy and free time for one person inside their working hours. Titles are never included. */
  async schedule(entityId: string, userId: string, fromIso?: string, toIso?: string): Promise<Schedule> {
    const u = await this.person(entityId, userId);
    const { f, t } = this.range(fromIso, toIso);
    const base = { userId, timeZone: u.timezone ?? 'UTC', from: f.toISOString(), to: t.toISOString() };
    const busy = mergeIntervals(await this.personalBusy(userId, f, t));
    const windows = workWindows(f, t, base.timeZone, u.ws ?? '09:00', u.we ?? '18:00');
    const now = Date.now();
    const free = freeSlots(windows, busy, new Date(Math.max(f.getTime(), now)), t);
    return {
      ...base,
      busy,
      free,
      freeNow: free.some((x) => new Date(x.start).getTime() <= now && now < new Date(x.end).getTime()),
    };
  }

  /**
   * For the live agent: is each person free for the next `minutes`, judged from their own calendar?
   * False when an event overlaps; true otherwise. Working hours are not part of this: the routing rule
   * for them stays where it was.
   */
  async freeFor(userIds: string[], minutes = 30): Promise<Map<string, boolean>> {
    const from = new Date();
    const to = new Date(from.getTime() + minutes * 60_000);
    const out = new Map<string, boolean>();
    if (!userIds.length) return out;
    const rows: Row[] = await this.ds.query(
      `select distinct user_id from calendar_events
        where user_id = any($1) and status = 'confirmed' and starts_at < $3 and ends_at > $2`,
      [userIds, from, to],
    );
    const busy = new Set(rows.map((r) => r.user_id as string));
    for (const id of userIds) out.set(id, !busy.has(id));
    return out;
  }

  /** First half-hour slot for the person that is inside working hours and free in their calendars. */
  async nextFree(entityId: string, userId: string, afterMinutes: number, lengthMinutes = 30): Promise<Date | null> {
    const from = new Date(Date.now() + afterMinutes * 60_000);
    const s = await this.schedule(entityId, userId, from.toISOString(), new Date(from.getTime() + 14 * 86_400_000).toISOString());
    const step = 30 * 60_000;
    for (const slot of s.free) {
      let t = Math.ceil(new Date(slot.start).getTime() / step) * step;
      while (t + lengthMinutes * 60_000 <= new Date(slot.end).getTime()) {
        if (t >= from.getTime()) return new Date(t);
        t += step;
      }
    }
    return null;
  }

  /** Puts a call the agent arranged on the representative's calendar so it counts as busy time. */
  async recordCall(entityId: string, userId: string, title: string, start: Date, minutes: number, callId: string): Promise<void> {
    try {
      const end = new Date(start.getTime() + minutes * 60_000);
      await this.ds.query(
        `insert into calendar_events (entity_id, user_id, title, kind, source, starts_at, ends_at, call_id)
         values ($1,$2,$3,'demo_call','handoff',$4,$5,$6)`,
        [entityId, userId, title.slice(0, 200), start, end, callId],
      );
    } catch (e) {
      this.log.warn(`Could not add the call to the calendar: ${e instanceof Error ? e.message : e}`);
    }
  }

  // ------------------------------------------------------------ internals

  private async personalBusy(userId: string, from: Date, to: Date): Promise<Interval[]> {
    const rows: Row[] = await this.ds.query(
      `select starts_at, ends_at from calendar_events where user_id = $1 and status = 'confirmed' and starts_at < $3 and ends_at > $2`,
      [userId, from, to],
    );
    return rows.map((r) => ({ start: new Date(r.starts_at).toISOString(), end: new Date(r.ends_at).toISOString() }));
  }

  private async person(entityId: string, userId: string): Promise<Row> {
    const rows: Row[] = await this.ds.query(
      `select id, timezone, to_char(work_start,'HH24:MI') as ws, to_char(work_end,'HH24:MI') as we from users where id = $1 and entity_id = $2`,
      [userId, entityId],
    );
    if (!rows[0]) throw new NotFoundException('No such teammate');
    return rows[0];
  }

  private range(fromIso?: string, toIso?: string): { f: Date; t: Date } {
    const f = fromIso ? new Date(fromIso) : new Date();
    const t = toIso ? new Date(toIso) : new Date(f.getTime() + 7 * 86_400_000);
    if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime()) || t <= f) throw new BadRequestException('Give a valid from and to, with to after from');
    if (t.getTime() - f.getTime() > MAX_DAYS * 86_400_000) throw new BadRequestException(`Ask for at most ${MAX_DAYS} days at a time`);
    return { f, t };
  }

  private ordered(s: Date, e: Date) {
    if (!(e > s)) throw new BadRequestException('The end must be after the start');
    if (e.getTime() - s.getTime() > 24 * 3_600_000) throw new BadRequestException('An event can be at most 24 hours long');
  }

  /** Serialises writes per person so two requests cannot both pass the clash check. */
  private async lock(m: { query: (q: string, p?: unknown[]) => Promise<unknown> }, userId: string) {
    await m.query('select pg_advisory_xact_lock(hashtext($1))', [`calendar:${userId}`]);
  }

  private async assertNoClash(m: { query: (q: string, p?: unknown[]) => Promise<any> }, userId: string, s: Date, e: Date, ignore?: string) {
    const clash: Row[] = await m.query(
      `select title from calendar_events where user_id = $1 and status = 'confirmed' and starts_at < $3 and ends_at > $2
         and ($4::uuid is null or id <> $4) limit 1`,
      [userId, s, e, ignore ?? null],
    );
    if (clash[0]) throw new ConflictException(`That time overlaps “${clash[0].title}”`);
  }
}
