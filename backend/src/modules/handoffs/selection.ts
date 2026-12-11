import { isWithinWorkingHours } from '../../common/time';

export interface Candidate {
  userId: string;
  fullName: string;
  roleId: string;
  priority: number;
  status: 'active' | 'inactive';
  availability: 'free' | 'busy' | 'away';
  timezone: string;
  workStart: string;
  workEnd: string;
  languages: string[];
  canJoinCalls: boolean;
}

export interface SelectionInput {
  candidates: Candidate[];
  roleId: string;
  backupRoleId: string | null;
  exclude: Set<string>;
  now: Date;
  respectWorkingHours: boolean;
  preferredLanguage?: string | undefined;
}

/**
 * Who should be asked first. Eligible people are active, free, allowed to join calls and inside
 * their working hours (when that rule is on). The topic's role goes first, then its backup role.
 * Inside a role: language match, then priority order, then name.
 */
export function selectCandidates(input: SelectionInput): Candidate[] {
  const eligible = (c: Candidate) =>
    c.status === 'active' &&
    c.canJoinCalls &&
    c.availability === 'free' &&
    !input.exclude.has(c.userId) &&
    (!input.respectWorkingHours || isWithinWorkingHours(input.now, c.timezone, c.workStart, c.workEnd));

  const lang = input.preferredLanguage?.toLowerCase();
  const order = (a: Candidate, b: Candidate) => {
    const la = lang && a.languages.some((l) => l.toLowerCase() === lang) ? 0 : 1;
    const lb = lang && b.languages.some((l) => l.toLowerCase() === lang) ? 0 : 1;
    return la - lb || a.priority - b.priority || a.fullName.localeCompare(b.fullName);
  };

  const primary = input.candidates.filter((c) => c.roleId === input.roleId && eligible(c)).sort(order);
  const backup = input.backupRoleId
    ? input.candidates.filter((c) => c.roleId === input.backupRoleId && eligible(c)).sort(order)
    : [];
  const seen = new Set<string>();
  return [...primary, ...backup].filter((c) => (seen.has(c.userId) ? false : (seen.add(c.userId), true)));
}

/**
 * When no candidate is available right now, pick the first-priority active user in the primary role
 * (falling back to the backup role only if the primary role has no active users) to schedule with.
 */
export function selectFallbackOwner(candidates: Candidate[], roleId: string | null | undefined): Candidate | undefined {
  return [...candidates]
    .filter((x) => x.status === 'active')
    .sort(
      (a, b) =>
        (a.roleId === roleId ? 0 : 1) - (b.roleId === roleId ? 0 : 1) ||
        a.priority - b.priority ||
        a.fullName.localeCompare(b.fullName),
    )[0];
}

/**
 * Next available slot inside working hours, at least `leadMinutes` after `now` (or `leadMinutes`
 * after the end of any overlapping/imminent Google Calendar meeting, chaining if another meeting
 * is scheduled within the slot window).
 */
export function nextSlot(
  now: Date,
  timeZone: string,
  workStart: string,
  workEnd: string,
  leadMinutes: number,
  busy: { start: string; end: string }[] = [],
  slotMinutes = 30,
): Date {
  const stepMs = 15 * 60 * 1000;
  const leadMs = leadMinutes * 60 * 1000;
  const slotMs = slotMinutes * 60 * 1000;
  const blocks = busy
    .map((b) => ({ s: Date.parse(b.start), e: Date.parse(b.end) }))
    .filter((b) => !isNaN(b.s) && !isNaN(b.e) && b.e > b.s)
    .sort((a, b) => a.s - b.s);

  const nowMs = now.getTime();
  // If currently in a meeting (or one starts within leadMs), start searching leadMs after it ends.
  const current = blocks.find((b) => b.s <= nowMs && nowMs < b.e);
  let t = current ? current.e + leadMs : nowMs + leadMs;

  for (let i = 0; i < 24 * 14 * 4; i++) {
    const candidate = new Date(t);
    if (!isWithinWorkingHours(candidate, timeZone, workStart, workEnd)) {
      t += stepMs;
      continue;
    }
    const blocking = blocks.find((b) => b.s < t + slotMs && b.e > t);
    if (blocking) {
      t = Math.max(t + stepMs, blocking.e + leadMs);
      continue;
    }
    return candidate;
  }
  return new Date(t);
}
