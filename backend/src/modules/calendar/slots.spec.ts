import { freeSlots, mergeIntervals, workWindows } from './slots';

describe('calendar slots', () => {
  it('merges overlapping busy blocks', () => {
    const m = mergeIntervals([
      { start: '2026-12-14T10:00:00Z', end: '2026-12-14T11:00:00Z' },
      { start: '2026-12-14T10:30:00Z', end: '2026-12-14T12:00:00Z' },
    ]);
    expect(m).toEqual([{ start: '2026-12-14T10:00:00.000Z', end: '2026-12-14T12:00:00.000Z' }]);
  });

  it('builds weekday working hours in the user zone (IST = UTC+5:30)', () => {
    const w = workWindows(new Date('2026-12-14T00:00:00Z'), new Date('2026-12-14T23:00:00Z'), 'Asia/Kolkata', '09:00', '18:00');
    expect(w).toContainEqual({ start: '2026-12-14T03:30:00.000Z', end: '2026-12-14T12:30:00.000Z' });
  });

  it('skips weekends', () => {
    expect(workWindows(new Date('2026-12-12T06:00:00Z'), new Date('2026-12-12T18:00:00Z'), 'UTC', '09:00', '18:00')).toEqual([]);
  });

  it('subtracts busy time and drops tiny gaps', () => {
    const windows = [{ start: '2026-12-14T09:00:00.000Z', end: '2026-12-14T17:00:00.000Z' }];
    const busy = [
      { start: '2026-12-14T10:00:00Z', end: '2026-12-14T11:00:00Z' },
      { start: '2026-12-14T11:05:00Z', end: '2026-12-14T16:00:00Z' },
    ];
    expect(freeSlots(windows, busy, new Date('2026-12-14T00:00:00Z'), new Date('2026-12-15T00:00:00Z'))).toEqual([
      { start: '2026-12-14T09:00:00.000Z', end: '2026-12-14T10:00:00.000Z' },
      { start: '2026-12-14T16:00:00.000Z', end: '2026-12-14T17:00:00.000Z' },
    ]);
  });
});
