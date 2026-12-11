import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthUser } from '../../common/decorators';
import { isValidTimeZone, isWithinWorkingHours } from '../../common/time';
import { OAuthService } from './oauth.service';

type Row = Record<string, any>;

export interface BusyInterval {
  start: string;
  end: string;
}

export interface FreeSlot {
  start: string;
  end: string;
}

export interface Availability {
  source: 'google' | 'none';
  connected: boolean;
  syncedAt: string | null;
  busy: BusyInterval[];
  free: FreeSlot[];
}

const WINDOW_DAYS = 7;
const MAX_WINDOW_DAYS = 30;
const SLOT_MINUTES = 30;
const CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Reads a user's real free/busy from their connected calendar and caches it locally.
 * The cache keeps the handoff path fast and lets calls work when the provider is briefly down.
 */
@Injectable()
export class FreeBusyService {
  private readonly log = new Logger('FreeBusy');

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly oauth: OAuthService,
  ) {}

  /** Fetch from Google and replace this user's cached windows for the requested range. */
  async sync(user: Pick<AuthUser, 'id' | 'entityId'>, from: Date, to: Date): Promise<boolean> {
    const token = await this.oauth.getAccessToken(user, 'google', 'calendar');
    if (!token) return false;

    let res: Response;
    try {
      res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          items: [{ id: 'primary' }],
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      this.log.warn(`Google free/busy network error for ${user.id}: ${err instanceof Error ? err.message : String(err)}`);
      await this.recordError(user.id, 'Free/busy request failed (network)');
      return false;
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      this.log.warn(`Google free/busy failed for ${user.id}: ${res.status} ${body.slice(0, 200)}`);
      await this.recordError(user.id, `Free/busy request failed (${res.status})`);
      return false;
    }

    const data = (await res.json()) as {
      calendars?: Record<string, { busy?: { start: string; end: string }[] }>;
    };
    const busy = (data.calendars?.['primary']?.busy ?? []).filter((b) => {
      const s = new Date(b.start);
      const e = new Date(b.end);
      return !isNaN(s.getTime()) && !isNaN(e.getTime()) && e > s;
    });

    // Replace cached blocks overlapping this window atomically.
    await this.ds.transaction(async (m) => {
      await m.query(
        `delete from calendar_busy_blocks
         where user_id = $1 and provider = 'google' and starts_at < $3 and ends_at > $2`,
        [user.id, from, to],
      );
      for (const b of busy) {
        await m.query(
          `insert into calendar_busy_blocks (user_id, entity_id, provider, starts_at, ends_at)
           values ($1,$2,'google',$3,$4)`,
          [user.id, user.entityId, b.start, b.end],
        );
      }
      await m.query(
        `update oauth_connections
         set last_error = null, calendar_synced_at = now()
         where user_id = $1 and provider = $2 and purpose = $3`,
        [user.id, 'google', 'calendar'],
      );
    });
    return true;
  }

  /**
   * Refresh Google Calendar free/busy for any of `userIds` whose cache is missing or stale.
   * Safe on the handoff path: skips users without a Google calendar connection and never throws.
   */
  async syncCandidatesIfStale(userIds: string[], entityId: string): Promise<void> {
    const unique = [...new Set(userIds)].filter(Boolean);
    if (!unique.length) return;
    const stale: Row[] = await this.ds.query(
      `select user_id, calendar_synced_at from oauth_connections
       where user_id = any($1) and entity_id = $2 and provider = 'google' and purpose = 'calendar'`,
      [unique, entityId],
    );
    const now = new Date();
    const to = new Date(now.getTime() + WINDOW_DAYS * 86400000);
    const due = stale.filter(
      (r) => !r.calendar_synced_at || now.getTime() - new Date(r.calendar_synced_at).getTime() > CACHE_TTL_MS,
    );
    await Promise.all(
      due.map((r) =>
        this.sync({ id: r.user_id as string, entityId }, now, to).catch((err) => {
          this.log.warn(`Candidate calendar sync failed for ${r.user_id}: ${err instanceof Error ? err.message : String(err)}`);
          return false;
        }),
      ),
    );
  }

  /** Cached busy intervals for a user in a window. Returns [] if not connected. */
  async getBusy(user: Pick<AuthUser, 'id'>, from: Date, to: Date): Promise<BusyInterval[]> {
    const rows: Row[] = await this.ds.query(
      `select starts_at, ends_at from calendar_busy_blocks
       where user_id = $1 and starts_at < $2 and ends_at > $3 order by starts_at`,
      [user.id, to, from],
    );
    return rows.map((r) => ({ start: new Date(r.starts_at).toISOString(), end: new Date(r.ends_at).toISOString() }));
  }

  /** True when the user has no busy block overlapping [start, end). */
  async isFree(user: AuthUser, start: Date, end: Date): Promise<boolean> {
    const rows: Row[] = await this.ds.query(
      `select 1 from calendar_busy_blocks
       where user_id = $1 and starts_at < $2 and ends_at > $3 limit 1`,
      [user.id, end, start],
    );
    return rows.length === 0;
  }

  /** Blocks a user's calendar locally for a scheduled handoff/follow-up slot. */
  async blockSlot(userId: string, entityId: string, start: Date, durationMinutes = SLOT_MINUTES): Promise<void> {
    const end = new Date(start.getTime() + durationMinutes * 60000);
    await this.ds.query(
      `insert into calendar_busy_blocks (user_id, entity_id, provider, starts_at, ends_at)
       values ($1, $2, 'scheduled', $3, $4)`,
      [userId, entityId, start, end],
    );
  }

  /**
   * Public API view: busy intervals plus computed 30-minute free slots inside the user's
   * working hours for the next 7 days (by default). Syncs when never synced, stale, or custom range.
   */
  async availability(user: AuthUser, fromInput?: string, toInput?: string): Promise<Availability> {
    const conn: Row[] = await this.ds.query(
      "select calendar_synced_at from oauth_connections where user_id = $1 and provider = 'google' and purpose = 'calendar'",
      [user.id],
    );
    if (!conn.length) {
      return { source: 'none', connected: false, syncedAt: null, busy: [], free: [] };
    }

    const { from, to } = this.resolveWindow(fromInput, toInput);
    const lastSyncedAt = conn[0]?.calendar_synced_at ? new Date(conn[0].calendar_synced_at) : null;
    const isStale = !lastSyncedAt || Date.now() - lastSyncedAt.getTime() > CACHE_TTL_MS;
    const hasCustomRange = Boolean(fromInput || toInput);

    if (isStale || hasCustomRange) {
      await this.sync(user, from, to);
    }

    const busy = await this.getBusy(user, from, to);
    const profile: Row[] = await this.ds.query(
      "select timezone, to_char(work_start,'HH24:MI') as work_start, to_char(work_end,'HH24:MI') as work_end from users where id = $1",
      [user.id],
    );
    const rawTz = profile[0]?.timezone as string | undefined;
    const tz = rawTz && isValidTimeZone(rawTz) ? rawTz : 'Asia/Kolkata';
    const ws = (profile[0]?.work_start as string) ?? '09:00';
    const we = (profile[0]?.work_end as string) ?? '18:00';
    const free = this.freeSlots(from, to, busy, tz, ws, we);

    const synced: Row[] = await this.ds.query(
      "select calendar_synced_at from oauth_connections where user_id = $1 and provider = 'google' and purpose = 'calendar'",
      [user.id],
    );
    return {
      source: 'google',
      connected: true,
      syncedAt: synced[0]?.calendar_synced_at ? new Date(synced[0].calendar_synced_at).toISOString() : null,
      busy,
      free,
    };
  }

  private resolveWindow(fromInput?: string, toInput?: string): { from: Date; to: Date } {
    const now = new Date();
    let from = fromInput ? new Date(fromInput) : now;
    let to = toInput ? new Date(toInput) : new Date(now.getTime() + WINDOW_DAYS * 86400000);
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || to <= from) {
      from = now;
      to = new Date(now.getTime() + WINDOW_DAYS * 86400000);
    }
    const maxTo = from.getTime() + MAX_WINDOW_DAYS * 86400000;
    if (to.getTime() > maxTo) {
      to = new Date(maxTo);
    }
    return { from, to };
  }

  private async recordError(userId: string, message: string): Promise<void> {
    await this.ds.query(
      'update oauth_connections set last_error = $1 where user_id = $2 and provider = $3 and purpose = $4',
      [message, userId, 'google', 'calendar'],
    );
  }

  private freeSlots(from: Date, to: Date, busy: BusyInterval[], timeZone: string, workStart: string, workEnd: string): FreeSlot[] {
    const step = SLOT_MINUTES * 60000;
    const start = Math.ceil(from.getTime() / step) * step;
    const slots: FreeSlot[] = [];
    for (let t = start; t + step <= to.getTime(); t += step) {
      const a = new Date(t);
      const b = new Date(t + step);
      if (
        !isWithinWorkingHours(a, timeZone, workStart, workEnd) ||
        !isWithinWorkingHours(new Date(b.getTime() - 1), timeZone, workStart, workEnd)
      ) {
        continue;
      }
      const overlaps = busy.some((x) => new Date(x.start) < b && new Date(x.end) > a);
      if (!overlaps) slots.push({ start: a.toISOString(), end: b.toISOString() });
    }
    return slots;
  }
}
