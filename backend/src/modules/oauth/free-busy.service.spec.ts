import type { DataSource } from 'typeorm';
import type { AuthUser } from '../../common/decorators';
import { FreeBusyService } from './free-busy.service';
import type { OAuthService } from './oauth.service';

const user: AuthUser = {
  id: 'user-1',
  entityId: 'entity-1',
  fullName: 'Sales Rep',
  username: 'rep',
  email: 'rep@example.com',
  roleKeys: ['sales'],
  permissions: [],
};

describe('FreeBusyService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function makeService(opts?: {
    token?: string | null;
    queries?: (sql: string, params?: unknown[]) => unknown[];
  }) {
    const queryLog: { sql: string; params?: unknown[] }[] = [];
    const manager = {
      query: jest.fn(async (sql: string, params?: unknown[]) => {
        queryLog.push({ sql, params });
        return opts?.queries ? opts.queries(sql, params) : [];
      }),
    };
    const ds = {
      query: jest.fn(async (sql: string, params?: unknown[]) => {
        queryLog.push({ sql, params });
        return opts?.queries ? opts.queries(sql, params) : [];
      }),
      transaction: jest.fn(async (fn: (m: typeof manager) => Promise<void>) => fn(manager)),
    } as unknown as DataSource;

    const oauth = {
      getAccessToken: jest.fn(async () => (opts?.token === undefined ? 'access-token' : opts.token)),
    } as unknown as OAuthService;

    return { svc: new FreeBusyService(ds, oauth), ds, manager, oauth, queryLog };
  }

  it('returns disconnected availability when no Google calendar connection exists', async () => {
    const { svc } = makeService({ queries: () => [] });
    const res = await svc.availability(user);
    expect(res).toEqual({
      source: 'none',
      connected: false,
      syncedAt: null,
      busy: [],
      free: [],
    });
  });

  it('syncs busy blocks from Google and updates calendar_synced_at', async () => {
    const { svc, manager } = makeService();
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        calendars: {
          primary: {
            busy: [
              { start: '2026-12-10T04:00:00Z', end: '2026-12-10T05:00:00Z' },
              { start: '2026-12-10T06:00:00Z', end: '2026-12-10T06:00:00Z' }, // zero-length ignored
            ],
          },
        },
      }),
    })) as unknown as typeof fetch;

    const ok = await svc.sync(user, new Date('2026-12-10T00:00:00Z'), new Date('2026-12-11T00:00:00Z'));
    expect(ok).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://www.googleapis.com/calendar/v3/freeBusy',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('delete from calendar_busy_blocks'),
      ['user-1', new Date('2026-12-10T00:00:00Z'), new Date('2026-12-11T00:00:00Z')],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('insert into calendar_busy_blocks'),
      ['user-1', 'entity-1', '2026-12-10T04:00:00Z', '2026-12-10T05:00:00Z'],
    );
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('calendar_synced_at = now()'),
      ['user-1', 'google', 'calendar'],
    );
  });

  it('records last_error and returns false when Google returns an HTTP error or network fails', async () => {
    const { svc, queryLog } = makeService();
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      text: async () => 'unauthorized',
    })) as unknown as typeof fetch;

    expect(await svc.sync(user, new Date('2026-12-10T00:00:00Z'), new Date('2026-12-11T00:00:00Z'))).toBe(false);
    expect(queryLog.some((q) => q.sql.includes('last_error = $1') && q.params?.[0] === 'Free/busy request failed (401)')).toBe(true);

    global.fetch = jest.fn(async () => {
      throw new Error('timeout');
    }) as unknown as typeof fetch;

    expect(await svc.sync(user, new Date('2026-12-10T00:00:00Z'), new Date('2026-12-11T00:00:00Z'))).toBe(false);
    expect(queryLog.some((q) => q.sql.includes('last_error = $1') && q.params?.[0] === 'Free/busy request failed (network)')).toBe(true);
  });

  it('computes 30-minute free slots inside working hours excluding busy intervals', async () => {
    const syncedAt = new Date().toISOString();
    const { svc, oauth } = makeService({
      queries: (sql) => {
        if (sql.includes('from oauth_connections')) return [{ calendar_synced_at: syncedAt }];
        if (sql.includes('from calendar_busy_blocks')) {
          return [{ starts_at: '2026-12-10T04:00:00.000Z', ends_at: '2026-12-10T05:00:00.000Z' }];
        }
        if (sql.includes('from users')) {
          return [{ timezone: 'Asia/Kolkata', work_start: '09:00', work_end: '11:00' }];
        }
        return [];
      },
    });
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        calendars: { primary: { busy: [{ start: '2026-12-10T04:00:00.000Z', end: '2026-12-10T05:00:00.000Z' }] } },
      }),
    })) as unknown as typeof fetch;

    // Thursday 2026-12-10 in Asia/Kolkata (+05:30): 09:00-11:00 IST is 03:30-05:30 UTC
    const res = await svc.availability(user, '2026-12-10T03:00:00.000Z', '2026-12-10T06:00:00.000Z');
    expect(res.source).toBe('google');
    expect(res.connected).toBe(true);
    expect(res.syncedAt).toBe(syncedAt);
    expect(res.busy).toEqual([{ start: '2026-12-10T04:00:00.000Z', end: '2026-12-10T05:00:00.000Z' }]);
    // 03:30-04:00 and 05:00-05:30 are free; 04:00-05:00 is busy; 03:00-03:30 and 05:30-06:00 are outside working hours
    expect(res.free).toEqual([
      { start: '2026-12-10T03:30:00.000Z', end: '2026-12-10T04:00:00.000Z' },
      { start: '2026-12-10T05:00:00.000Z', end: '2026-12-10T05:30:00.000Z' },
    ]);
    expect(oauth.getAccessToken).toHaveBeenCalledTimes(1);
  });

  it('skips Google sync on default window when cache is fresh even if busy is empty', async () => {
    const freshSync = new Date(Date.now() - 60_000).toISOString();
    const { svc, oauth } = makeService({
      queries: (sql) => {
        if (sql.includes('from oauth_connections')) return [{ calendar_synced_at: freshSync }];
        if (sql.includes('from users')) return [{ timezone: 'UTC', work_start: '09:00', work_end: '10:00' }];
        return [];
      },
    });

    const res = await svc.availability(user);
    expect(oauth.getAccessToken).not.toHaveBeenCalled();
    expect(res.syncedAt).toBe(freshSync);
    expect(res.busy).toEqual([]);
  });

  it('checks isFree against cached busy blocks', async () => {
    const busySvc = makeService({ queries: () => [{ '?column?': 1 }] }).svc;
    expect(await busySvc.isFree(user, new Date('2026-12-10T04:00:00Z'), new Date('2026-12-10T04:30:00Z'))).toBe(false);

    const freeSvc = makeService({ queries: () => [] }).svc;
    expect(await freeSvc.isFree(user, new Date('2026-12-10T05:00:00Z'), new Date('2026-12-10T05:30:00Z'))).toBe(true);
  });

  it('syncCandidatesIfStale only syncs candidates with missing or stale calendar sync', async () => {
    const fresh = new Date(Date.now() - 60_000).toISOString();
    const stale = new Date(Date.now() - 10 * 60_000).toISOString();
    const { svc, oauth } = makeService({
      queries: (sql) => {
        if (sql.includes('from oauth_connections')) {
          return [
            { user_id: 'u-fresh', calendar_synced_at: fresh },
            { user_id: 'u-stale', calendar_synced_at: stale },
            { user_id: 'u-never', calendar_synced_at: null },
          ];
        }
        return [];
      },
    });
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ calendars: { primary: { busy: [] } } }),
    })) as unknown as typeof fetch;

    await svc.syncCandidatesIfStale(['u-fresh', 'u-stale', 'u-never', 'u-stale'], 'entity-1');
    expect(oauth.getAccessToken).toHaveBeenCalledTimes(2);
    expect(oauth.getAccessToken).toHaveBeenCalledWith({ id: 'u-stale', entityId: 'entity-1' }, 'google', 'calendar');
    expect(oauth.getAccessToken).toHaveBeenCalledWith({ id: 'u-never', entityId: 'entity-1' }, 'google', 'calendar');
  });

  it('blockSlot inserts a scheduled busy block for the slot duration', async () => {
    const { svc, ds } = makeService();
    const start = new Date('2026-12-10T05:00:00.000Z');
    await svc.blockSlot('user-1', 'entity-1', start, 30);
    expect(ds.query).toHaveBeenCalledWith(
      expect.stringContaining("'scheduled'"),
      ['user-1', 'entity-1', start, new Date('2026-12-10T05:30:00.000Z')],
    );
  });
});
