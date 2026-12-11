import { Candidate, nextSlot, selectCandidates, selectFallbackOwner } from './selection';

const base: Candidate = { userId: 'u', fullName: 'A', roleId: 'sales', priority: 1, status: 'active', availability: 'free', timezone: 'Asia/Kolkata', workStart: '09:00', workEnd: '18:00', languages: ['English'], canJoinCalls: true };
const mk = (o: Partial<Candidate>): Candidate => ({ ...base, ...o });
const noon = new Date('2026-12-10T06:30:00Z'); // 12:00 in Kolkata, a Thursday

describe('selectCandidates', () => {
  const input = (c: Candidate[], extra = {}) => ({ candidates: c, roleId: 'sales', backupRoleId: 'am', exclude: new Set<string>(), now: noon, respectWorkingHours: false, ...extra });

  it('orders by priority inside the topic role', () => {
    const r = selectCandidates(input([mk({ userId: 'b', fullName: 'B', priority: 2 }), mk({ userId: 'a', fullName: 'A', priority: 1 })]));
    expect(r.map((c) => c.userId)).toEqual(['a', 'b']);
  });
  it('puts the backup role after the topic role', () => {
    const r = selectCandidates(input([mk({ userId: 'x', roleId: 'am', priority: 1 }), mk({ userId: 'y', priority: 5 })]));
    expect(r.map((c) => c.userId)).toEqual(['y', 'x']);
  });
  it('skips busy, away, inactive, excluded and non-call roles', () => {
    const r = selectCandidates(
      input(
        [mk({ userId: '1', availability: 'busy' }), mk({ userId: '2', availability: 'away' }), mk({ userId: '3', status: 'inactive' }), mk({ userId: '4' }), mk({ userId: '5', canJoinCalls: false }), mk({ userId: '6' })],
        { exclude: new Set(['4']) },
      ),
    );
    expect(r.map((c) => c.userId)).toEqual(['6']);
  });
  it('prefers a language match', () => {
    const r = selectCandidates(input([mk({ userId: 'e', priority: 1 }), mk({ userId: 'h', priority: 2, languages: ['Hindi'] })], { preferredLanguage: 'hindi' }));
    expect(r[0]!.userId).toBe('h');
  });
  it('loops through all users in primary role then backup role until finding an available user', () => {
    const r = selectCandidates(
      input([
        mk({ userId: 's1', roleId: 'sales', priority: 1, availability: 'busy' }),
        mk({ userId: 's2', roleId: 'sales', priority: 2, availability: 'away' }),
        mk({ userId: 'b1', roleId: 'am', priority: 1, availability: 'busy' }),
        mk({ userId: 'b2', roleId: 'am', priority: 2, availability: 'free' }),
        mk({ userId: 'b3', roleId: 'am', priority: 3, availability: 'free' }),
      ]),
    );
    expect(r.map((c) => c.userId)).toEqual(['b2', 'b3']);
  });

  it('respects working hours only when asked', () => {
    const night = new Date('2026-12-10T20:00:00Z');
    expect(selectCandidates(input([mk({})], { now: night, respectWorkingHours: true }))).toHaveLength(0);
    expect(selectCandidates(input([mk({})], { now: night, respectWorkingHours: false }))).toHaveLength(1);
  });
});

describe('nextSlot', () => {
  it('lands inside working hours on a weekday', () => {
    const fridayNight = new Date('2026-12-11T20:00:00Z'); // Saturday 01:30 in Kolkata
    const slot = nextSlot(fridayNight, 'Asia/Kolkata', '09:00', '18:00', 60);
    expect(slot.getTime()).toBeGreaterThan(fridayNight.getTime());
    expect(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(slot)).toBe('Mon');
  });

  it('schedules 15 mins after an ongoing meeting ends', () => {
    const now = new Date('2026-12-10T05:00:00Z'); // 10:30 IST
    const slot = nextSlot(now, 'Asia/Kolkata', '09:00', '18:00', 15, [
      { start: '2026-12-10T04:30:00Z', end: '2026-12-10T05:30:00Z' }, // 10:00-11:00 IST
    ]);
    expect(slot.toISOString()).toBe('2026-12-10T05:45:00.000Z'); // 11:15 IST
  });

  it('chains past another meeting scheduled within 15 mins of the first', () => {
    const now = new Date('2026-12-10T05:00:00Z'); // 10:30 IST
    const slot = nextSlot(now, 'Asia/Kolkata', '09:00', '18:00', 15, [
      { start: '2026-12-10T04:30:00Z', end: '2026-12-10T05:30:00Z' }, // 10:00-11:00 IST
      { start: '2026-12-10T05:55:00Z', end: '2026-12-10T06:30:00Z' }, // 11:25-12:00 IST (within 30m slot from 11:15)
    ]);
    expect(slot.toISOString()).toBe('2026-12-10T06:45:00.000Z'); // 12:15 IST
  });
});

describe('selectFallbackOwner', () => {
  it('picks the first-priority active user in the primary role when nobody is available', () => {
    const owner = selectFallbackOwner(
      [
        mk({ userId: 'b1', roleId: 'am', priority: 1, availability: 'busy' }),
        mk({ userId: 's2', roleId: 'sales', priority: 2, availability: 'busy' }),
        mk({ userId: 's1', roleId: 'sales', priority: 1, availability: 'busy' }),
      ],
      'sales',
    );
    expect(owner?.userId).toBe('s1');
  });
});
