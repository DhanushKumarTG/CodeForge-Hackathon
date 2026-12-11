import type { ChatClient, OrRequest } from '../agent/openrouter.client';
import { InsightsInput, anchorToCall, citableSeconds, generateInsights, rulesInsights, transcriptFor } from './insights';
import type { EventLike } from './report';

const ev = (o: Partial<EventLike>): EventLike => ({ at_sec: 0, type: 'note', topic: null, screen: null, body: '', meta: {}, ...o });

const events: EventLike[] = [
  ev({ at_sec: 5, type: 'agent_said', body: 'Hi Rahul, let us start with the board.' }),
  ev({ at_sec: 12, type: 'prospect_said', body: 'How much does it cost for 25 users?' }),
  ev({ at_sec: 12, type: 'question', topic: 'pricing', body: 'How much does it cost for 25 users?' }),
  ev({ at_sec: 30, type: 'prospect_said', body: 'Hmm, that seems too expensive for us.' }),
  ev({ at_sec: 41, type: 'confusion', screen: 'assign', body: 'where do I assign?' }),
  ev({ at_sec: 55, type: 'feature_gap', body: 'WhatsApp alerts', meta: { feature: 'WhatsApp alerts' } }),
  ev({ at_sec: 70, type: 'handoff', topic: 'pricing', body: 'Priya (Sales) joined the call', meta: { stage: 'joined', name: 'Priya Sharma' } }),
  ev({ at_sec: 80, type: 'teammate_said', body: 'Happy to walk through the plans.', meta: { name: 'Priya Sharma' } }),
];

const input: InsightsInput = {
  prospectName: 'Rahul Verma',
  prospectCompany: 'Verma Logistics',
  goal: 'Track deliveries',
  product: 'TaskNest',
  entityName: 'TaskNest Pvt Ltd',
  durationSec: 300,
  rating: 1,
  ownerName: 'Priya Sharma',
  nextStep: 'Priya Sharma to follow up with Rahul Verma',
  events,
};

const good = {
  summary: ['Rahul saw the board.', 'Asked about pricing.'],
  interestScore: { value: 72, reason: 'Asked about pricing and asked for a person.', evidence: [12, 70] },
  questions: [{ atSec: 12, text: 'How much for 25 users?', topic: 'pricing', answeredBy: 'human' }],
  confusionPoints: [{ atSec: 41, screen: 'Assign', note: 'Could not find assign.' }],
  objections: [{ atSec: 30, text: 'Seems too expensive', severity: 'high' }],
  featureRequests: [{ atSec: 55, feature: 'WhatsApp alerts', note: '' }],
  handoffs: [{ atSec: 70, reason: 'Pricing', who: 'Priya Sharma' }],
  productActions: [{ action: 'Make assign easier to find', why: 'Confusion at 00:41', evidence: [41] }],
  followUpEmail: { subject: 'Thanks Rahul', body: 'Hi Rahul, thanks for your time.' },
};

const fake = (answers: (string | Error)[]): ChatClient & { calls: OrRequest[] } => {
  const calls: OrRequest[] = [];
  return {
    calls,
    async chat(req) {
      calls.push(req);
      const a = answers[Math.min(calls.length - 1, answers.length - 1)]!;
      if (a instanceof Error) throw a;
      return { model: 'fake/model', choices: [{ message: { role: 'assistant', content: a }, finish_reason: 'stop' }] };
    },
  };
};

describe('citations', () => {
  it('lists the seconds at which something was recorded', () => expect(citableSeconds(events)).toEqual([5, 12, 30, 41, 55, 70, 80]));

  it('moves a made-up timestamp to the nearest real moment and drops one with nothing near it', () => {
    const body = anchorToCall(
      { ...good, questions: [{ atSec: 14, text: 'near', topic: null, answeredBy: 'agent' }], objections: [{ atSec: 5000, text: 'invented', severity: 'low' }] } as never,
      citableSeconds(events),
    );
    expect(body.questions[0]!.atSec).toBe(12);
    expect(body.objections).toEqual([]);
  });
});

describe('transcript for the model', () => {
  const t = transcriptFor(events);
  it('puts the seconds first so they can be cited', () => expect(t).toContain('[12s 00:12] PROSPECT: How much does it cost for 25 users?'));
  it('names the teammate and the handoff', () => {
    expect(t).toContain('TEAMMATE Priya Sharma: Happy to walk through the plans.');
    expect(t).toContain('HANDOFF (joined)');
  });
});

describe('rulesInsights', () => {
  const r = rulesInsights(input);
  it('scores interest from buying signals', () => expect(r.interestScore.value).toBeGreaterThan(50));
  it('finds the objection by what the prospect said', () => expect(r.objections.map((o) => o.atSec)).toEqual([30]));
  it('marks a question answered by a person when a teammate spoke after it', () => expect(r.questions[0]!.answeredBy).toBe('human'));
  it('turns gaps into feature requests and product actions', () => {
    expect(r.featureRequests[0]!.feature).toBe('WhatsApp alerts');
    expect(r.productActions.some((a) => a.action.includes('WhatsApp alerts'))).toBe(true);
  });
  it('writes an email to the prospect from the owner', () => {
    expect(r.followUpEmail.body).toContain('Hi Rahul');
    expect(r.followUpEmail.body).toContain('Priya Sharma');
  });
  it('stays in range for a short call that went badly', () => {
    const s = rulesInsights({ ...input, durationSec: 20, rating: -1, events: [ev({ at_sec: 3, type: 'prospect_said', body: 'not sure about this' })] }).interestScore.value;
    expect(s).toBeGreaterThanOrEqual(5);
    expect(s).toBeLessThan(40);
  });
});

describe('generateInsights', () => {
  it('uses the model answer and checks its citations', async () => {
    const c = fake([JSON.stringify({ ...good, objections: [{ atSec: 9999, text: 'invented', severity: 'low' }] })]);
    const out = await generateInsights(c, 'm', input);
    expect(out.by).toBe('model');
    expect(out.interestScore.value).toBe(72);
    expect(out.objections).toEqual([]);
    expect(out.questions[0]!.atSec).toBe(12);
  });

  it('accepts an answer wrapped in a code fence and clamps long text', async () => {
    const c = fake(['```json\n' + JSON.stringify({ ...good, followUpEmail: { subject: 'x'.repeat(500), body: 'ok' } }) + '\n```']);
    const out = await generateInsights(c, 'm', input);
    expect(out.by).toBe('model');
    expect(out.followUpEmail.subject).toHaveLength(120);
  });

  it('tries once more with the problem spelled out when the answer is not valid', async () => {
    const c = fake(['not json at all', JSON.stringify(good)]);
    const out = await generateInsights(c, 'm', input);
    expect(out.by).toBe('model');
    expect(c.calls).toHaveLength(2);
    expect(c.calls[1]!.messages.at(-1)!.content).toMatch(/not valid/);
  });

  it('falls back to the rules after two bad answers', async () => {
    const c = fake(['nope', '{"summary":[]}']);
    const out = await generateInsights(c, 'm', input);
    expect(out.by).toBe('rules');
    expect(out.note).toMatch(/built-in rules/);
    expect(c.calls).toHaveLength(2);
  });

  it('does not retry a network failure', async () => {
    const c = fake([new Error('boom')]);
    const out = await generateInsights(c, 'm', input);
    expect(out.by).toBe('rules');
    expect(c.calls).toHaveLength(1);
  });

  it('uses the rules when there is no model', async () => {
    const out = await generateInsights(null, '', input);
    expect(out.by).toBe('rules');
    expect(out.followUpEmail.subject).toMatch(/Rahul/);
  });

  it('does not call the model for a call with no conversation', async () => {
    const c = fake([JSON.stringify(good)]);
    const out = await generateInsights(c, 'm', { ...input, events: [ev({ at_sec: 1, type: 'note', body: 'x' })] });
    expect(out.by).toBe('rules');
    expect(c.calls).toHaveLength(0);
  });
});
