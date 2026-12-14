export interface Interval {
  /** ISO-8601 instants (UTC). */
  start: string;
  end: string;
}

export interface Schedule {
  userId: string;
  timeZone: string;
  from: string;
  to: string;
  /** Booked time. Titles are never exposed here. */
  busy: Interval[];
  /** Working hours minus busy time and minus the past: when a call could be put through. */
  free: Interval[];
  freeNow: boolean | null;
}
