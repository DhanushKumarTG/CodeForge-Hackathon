import { EventLike, buildReport, summarise } from './report';

const ev = (o: Partial<EventLike>): EventLike => ({ at_sec: 0, type: 'note', topic: null, screen: null, body: '', meta: {}, ...o });

describe('buildReport', () => {
  const events = [
    ev({ at_sec: 10, type: 'action', screen: 'board', body: 'Opens board' }),
    ev({ at_sec: 20, type: 'question', topic: 'pricing', body: 'How much?' }),
    ev({ at_sec: 30, type: 'confusion', screen: 'assign', body: 'where?' }),
    ev({ at_sec: 40, type: 'feature_gap', body: 'WhatsApp', meta: { feature: 'WhatsApp alerts' } }),
    ev({ at_sec: 50, type: 'handoff', body: 'Priya joined', meta: { stage: 'joined' } }),
    ev({ at_sec: 55, type: 'handoff', body: 'Offered', meta: { stage: 'offered' } }),
  ];
  const r = buildReport(events);
  it('counts what happened', () => expect(r.counts).toEqual({ questions: 1, confusions: 1, handoffs: 1, featureGaps: 1, actions: 1 }));
  it('orders the timeline', () => expect(r.timeline.map((t) => t.type)).toEqual(['question', 'confusion', 'feature_gap', 'handoff']));
  it('lists covered screens once', () => expect(r.covered).toEqual(['board']));
  it('summarises in plain words', () => expect(summarise('Rahul Verma', r, 'Priya Sharma', 300)).toMatch(/Rahul Verma saw the delivery board in a 5-minute demo\..*Priya Sharma joined/));
});
