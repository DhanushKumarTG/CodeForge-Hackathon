import { Candidate, nextSlot, selectCandidates } from './selection';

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
  it('skips someone whose own calendar has a meeting on now', () => {
    const r = selectCandidates(input([mk({ userId: 'in-meeting', priority: 1, calendarFree: false }), mk({ userId: 'open', priority: 2, calendarFree: true })]));
    expect(r.map((c) => c.userId)).toEqual(['open']);
  });
  it('prefers a language match', () => {
    const r = selectCandidates(input([mk({ userId: 'e', priority: 1 }), mk({ userId: 'h', priority: 2, languages: ['Hindi'] })], { preferredLanguage: 'hindi' }));
    expect(r[0]!.userId).toBe('h');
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
});
