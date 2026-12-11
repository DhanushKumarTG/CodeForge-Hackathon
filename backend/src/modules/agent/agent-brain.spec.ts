import { SAMPLE_MAP } from '../products/sample-map';
import {
  RuleBasedBrain,
  agentPromisedImmediateInvite,
  handoffTopicFromText,
  isNo,
  isYes,
  matchFeature,
  wantsTeammateNow,
} from './agent-brain';

const brain = new RuleBasedBrain();
const run = (text: string, extra = {}) =>
  brain.respond({ text, map: SAMPLE_MAP, currentScreen: 'board', prospectName: 'Rahul Verma', unknownStreak: 0, alwaysHuman: new Set(['pricing']), roleNames: { pricing: 'Sales Rep', missing_feature: 'Product Manager' }, ...extra });

describe('RuleBasedBrain', () => {
  it('shows a matching feature on screen', () => {
    const o = run('Can it remind us about late deliveries?');
    expect(o.intent).toBe('feature');
    expect(o.events.some((e) => e.type === 'action' && e.screen === 'reminders')).toBe(true);
  });
  it('offers a person for pricing and never guesses a number', () => {
    const o = run('What does it cost for 25 users?');
    expect(o.offer?.topic).toBe('pricing');
    expect(o.replies.join(' ')).not.toMatch(/\$|₹|\d{3}/);
  });
  it('records a feature gap and offers the product team', () => {
    const o = run('Do you have WhatsApp alerts?');
    expect(o.events.map((e) => e.type)).toContain('feature_gap');
    expect(o.offer?.topic).toBe('missing_feature');
  });
  it('flags confusion and replays the screen', () => {
    const o = run('Sorry, where was that button?');
    expect(o.intent).toBe('confusion');
    expect(o.events.map((e) => e.type)).toEqual(['confusion', 'action']);
  });
  it('asks for clarity once, then offers a person', () => {
    expect(run('hmm blorp').offer).toBeUndefined();
    expect(run('hmm blorp', { unknownStreak: 1 }).offer?.topic).toBe('custom_setup');
  });
  it('reads yes and no', () => {
    expect(isYes('Yes please')).toBe(true);
    expect(isNo('not now')).toBe(true);
    expect(isYes('no')).toBe(false);
  });
  it('detects direct human requests', () => {
    expect(handoffTopicFromText('Can you add a sales person to the call?')).toBe('pricing');
    expect(wantsTeammateNow('Please add a sales rep', false)).toBe(true);
    expect(wantsTeammateNow('What about reminders?', false)).toBe(false);
    expect(agentPromisedImmediateInvite("I'll forward this request to the team.")).toBe(true);
  });
  it('matches nothing for gibberish', () => {
    expect(matchFeature('zzz qqq', SAMPLE_MAP)).toBeNull();
  });
});
