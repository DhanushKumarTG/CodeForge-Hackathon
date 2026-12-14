/** Mock shapes aligned with GET /calendar/me and /calendar/events (sample: priya.sharma sales). */

export type JuryCalKind = "meeting" | "focus" | "block" | "demo_call";

export interface JuryCalEvent {
  id: string;
  title: string;
  notes: string;
  kind: JuryCalKind;
  source: "manual" | "handoff";
  startsAt: string;
  endsAt: string;
}

export interface JuryAvailability {
  timeZone: string;
  free: { start: string; end: string }[];
  freeNow: boolean | null;
}

export type JurySalesCalendarMode = "free_now" | "busy_book";

const tz = "Asia/Kolkata";

function at(dayOffset: number, h: number, m: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

/** Sample calendar MetaMate reads before routing pricing handoffs to sales. */
export function jurySalesCalendar(mode: JurySalesCalendarMode): {
  availability: JuryAvailability;
  events: JuryCalEvent[];
} {
  if (mode === "free_now") {
    return {
      availability: {
        timeZone: tz,
        freeNow: true,
        free: [
          { start: at(0, 0, 0), end: at(0, 13, 0) },
          { start: at(0, 14, 30), end: at(0, 18, 0) },
        ],
      },
      events: [
        {
          id: "e1",
          title: "Team stand-up",
          notes: "",
          kind: "meeting",
          source: "manual",
          startsAt: at(0, 9, 30),
          endsAt: at(0, 10, 0),
        },
        {
          id: "e2",
          title: "Pipeline review",
          notes: "",
          kind: "block",
          source: "manual",
          startsAt: at(0, 13, 0),
          endsAt: at(0, 14, 30),
        },
      ],
    };
  }

  return {
    availability: {
      timeZone: tz,
      freeNow: false,
      free: [
        { start: at(1, 11, 0), end: at(1, 12, 0) },
        { start: at(2, 15, 0), end: at(2, 16, 30) },
        { start: at(4, 11, 0), end: at(4, 12, 0) },
      ],
    },
    events: [
      {
        id: "e3",
        title: "Customer call — Nova Freight",
        notes: "",
        kind: "demo_call",
        source: "manual",
        startsAt: at(0, 10, 0),
        endsAt: at(0, 11, 0),
      },
      {
        id: "e4",
        title: "Not available",
        notes: "On-site",
        kind: "block",
        source: "manual",
        startsAt: at(0, 11, 0),
        endsAt: at(0, 17, 0),
      },
    ],
  };
}