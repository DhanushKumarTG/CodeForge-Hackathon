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
  /** False when the person's own calendar has something on right now. Unset means not checked. */
  calendarFree?: boolean;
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
    c.calendarFree !== false &&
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

/** Next top-of-hour slot that falls on a weekday inside working hours, at least `leadMinutes` away. */
export function nextSlot(now: Date, timeZone: string, workStart: string, workEnd: string, leadMinutes: number): Date {
  const step = 30 * 60 * 1000;
  let t = new Date(Math.ceil((now.getTime() + leadMinutes * 60 * 1000) / step) * step);
  for (let i = 0; i < 24 * 14 * 2; i++) {
    if (isWithinWorkingHours(t, timeZone, workStart, workEnd)) return t;
    t = new Date(t.getTime() + step);
  }
  return t;
}
