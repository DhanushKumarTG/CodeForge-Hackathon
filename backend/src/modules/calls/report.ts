export interface EventLike {
  at_sec: number;
  type: string;
  topic: string | null;
  screen: string | null;
  body: string;
  meta: Record<string, any>;
}

export interface Report {
  counts: { questions: number; confusions: number; handoffs: number; featureGaps: number; actions: number };
  asked: { atSec: number; text: string; topic: string | null }[];
  confused: { atSec: number; text: string; screen: string | null }[];
  gaps: { atSec: number; feature: string }[];
  covered: string[];
  timeline: { atSec: number; type: 'question' | 'confusion' | 'handoff' | 'feature_gap'; label: string }[];
}

/** Everything a person needs after a call, derived only from the events that were recorded. */
export function buildReport(events: EventLike[]): Report {
  const asked = events.filter((e) => e.type === 'question').map((e) => ({ atSec: e.at_sec, text: e.body, topic: e.topic }));
  const confused = events.filter((e) => e.type === 'confusion').map((e) => ({ atSec: e.at_sec, text: e.body, screen: e.screen }));
  const gaps = events.filter((e) => e.type === 'feature_gap').map((e) => ({ atSec: e.at_sec, feature: String(e.meta?.feature ?? e.body) }));
  const handoffs = events.filter((e) => e.type === 'handoff' && e.meta?.stage === 'joined');
  const covered = [...new Set(events.filter((e) => e.type === 'action' && e.screen).map((e) => e.screen as string))];
  const timeline: Report['timeline'] = [
    ...asked.map((a) => ({ atSec: a.atSec, type: 'question' as const, label: a.text })),
    ...confused.map((c) => ({ atSec: c.atSec, type: 'confusion' as const, label: c.text })),
    ...gaps.map((g) => ({ atSec: g.atSec, type: 'feature_gap' as const, label: g.feature })),
    ...handoffs.map((h) => ({ atSec: h.at_sec, type: 'handoff' as const, label: h.body })),
  ].sort((a, b) => a.atSec - b.atSec);
  return {
    counts: {
      questions: asked.length,
      confusions: confused.length,
      handoffs: handoffs.length,
      featureGaps: gaps.length,
      actions: events.filter((e) => e.type === 'action').length,
    },
    asked,
    confused,
    gaps,
    covered,
    timeline,
  };
}

const SCREEN_LABEL: Record<string, string> = {
  board: 'the delivery board',
  assign: 'assigning to a team',
  reminders: 'reminders',
  filter: 'the team filter',
  approvals: 'manager approval',
  reports: 'reports',
};

export const screenLabel = (s: string) => SCREEN_LABEL[s] ?? s;

/** A short plain-language summary for the recap and the call list. */
export function summarise(prospectName: string, report: Report, handoffName: string | null, durationSec: number): string {
  const mins = Math.max(1, Math.round(durationSec / 60));
  const parts = [`${prospectName} saw ${report.covered.length ? report.covered.map(screenLabel).join(', ') : 'the product'} in a ${mins}-minute demo.`];
  if (report.counts.questions) parts.push(`${report.counts.questions} question${report.counts.questions === 1 ? '' : 's'} came up.`);
  if (report.counts.confusions) parts.push(`${report.counts.confusions} moment${report.counts.confusions === 1 ? '' : 's'} of confusion.`);
  if (report.gaps.length) parts.push(`Asked about: ${report.gaps.map((g) => g.feature).join(', ')}.`);
  if (handoffName) parts.push(`${handoffName} joined the call.`);
  return parts.join(' ');
}
