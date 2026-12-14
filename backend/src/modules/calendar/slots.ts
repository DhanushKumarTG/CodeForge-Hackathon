import type { Interval } from './calendar.types';

const ms = (s: string) => new Date(s).getTime();

/** Sorts and merges overlapping or touching intervals. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list
    .map((i) => ({ s: ms(i.start), e: ms(i.end) }))
    .filter((i) => Number.isFinite(i.s) && Number.isFinite(i.e) && i.e > i.s)
    .sort((a, b) => a.s - b.s);
  const out: { s: number; e: number }[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.s <= last.e) last.e = Math.max(last.e, i.e);
    else out.push({ ...i });
  }
  return out.map((i) => ({ start: new Date(i.s).toISOString(), end: new Date(i.e).toISOString() }));
}

/** The UTC instant at which a wall clock reads `y-m-d hh:mm` in `timeZone`. */
export function zonedInstant(y: number, m: number, d: number, hh: number, mm: number, timeZone: string): number {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(new Date(guess));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const shown = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
  return guess - (shown - guess);
}

/** Weekday working-hours windows that overlap [from, to]. `start`/`end` are "HH:MM" in `timeZone`. */
export function workWindows(from: Date, to: Date, timeZone: string, start: string, end: string): Interval[] {
  const [sh, sm] = start.split(':').map(Number) as [number, number];
  const [eh, em] = end.split(':').map(Number) as [number, number];
  const out: Interval[] = [];
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' });
  // One day either side of the range, to cover zone offsets.
  for (let t = from.getTime() - 86_400_000; t <= to.getTime() + 86_400_000; t += 86_400_000) {
    const parts = dayFmt.formatToParts(new Date(t));
    const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '';
    if (['Sat', 'Sun'].includes(get('weekday'))) continue;
    const y = Number(get('year'));
    const m = Number(get('month'));
    const d = Number(get('day'));
    const s = zonedInstant(y, m, d, sh, sm, timeZone);
    const e = zonedInstant(y, m, d, eh, em, timeZone);
    if (e > s && e > from.getTime() && s < to.getTime()) out.push({ start: new Date(s).toISOString(), end: new Date(e).toISOString() });
  }
  return mergeIntervals(out);
}

/** Subtracts `busy` from `windows`, clips to [from, to] and drops gaps shorter than `minMinutes`. */
export function freeSlots(windows: Interval[], busy: Interval[], from: Date, to: Date, minMinutes = 15): Interval[] {
  const blocked = mergeIntervals(busy).map((i) => ({ s: ms(i.start), e: ms(i.end) }));
  const out: Interval[] = [];
  for (const w of windows) {
    let cursor = Math.max(ms(w.start), from.getTime());
    const end = Math.min(ms(w.end), to.getTime());
    for (const b of blocked) {
      if (b.e <= cursor || b.s >= end) continue;
      if (b.s > cursor) push(out, cursor, b.s, minMinutes);
      cursor = Math.max(cursor, b.e);
    }
    if (cursor < end) push(out, cursor, end, minMinutes);
  }
  return out;
}

function push(out: Interval[], s: number, e: number, minMinutes: number) {
  if (e - s >= minMinutes * 60_000) out.push({ start: new Date(s).toISOString(), end: new Date(e).toISOString() });
}
