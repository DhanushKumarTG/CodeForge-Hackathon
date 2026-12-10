import { LlmBrain, toMessages, toReplies } from './llm-brain';
import type { ChatClient, OrResponse } from './openrouter.client';
import { keyProblem } from './agent.service';

const fake = (...rs: OrResponse[]): ChatClient => {
  let i = 0;
  return { chat: async () => rs[Math.min(i++, rs.length - 1)]! };
};
const text = (content: string): OrResponse => ({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] });
const tool = (name: string, args: object): OrResponse => ({
  choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 't1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }],
});
const input: any = { productName: 'P', text: 'hello', history: [], screens: [{ key: '/a', label: 'A' }], map: {}, currentScreen: null, prospectName: 'Sam', unknownStreak: 0, alwaysHuman: new Set(['pricing']), roleNames: { pricing: 'Sales' } };
const brain = (c: ChatClient) => new LlmBrain(c, { model: 'm', maxTokens: 100 });

describe('LlmBrain', () => {
  it('shows a valid screen through a tool call', async () => {
    const o = await brain(fake(tool('show_screen', { screen: '/a' }), text('Here it is. Want more?'))).respond(input);
    expect(o.events.some((e) => (e as { screen?: string }).screen === '/a')).toBe(true);
    expect(o.trace?.toolCalls).toEqual([{ name: 'show_screen', ok: true }]);
  });
  it('refuses a screen that does not exist', async () => {
    const o = await brain(fake(tool('show_screen', { screen: '/secret' }), text('Sorry.'))).respond(input);
    expect(o.trace?.toolCalls?.[0]?.ok).toBe(false);
    expect(o.events.some((e) => (e as { screen?: string }).screen === '/secret')).toBe(false);
  });
  it('forces a teammate offer for pricing even if the model does not', async () => {
    const o = await brain(fake(text('It is cheap.'))).respond({ ...input, text: 'what is the price?' });
    expect(o.offer?.topic).toBe('pricing');
    expect(o.replies.at(-1)).toContain('?');
  });
  it('throws on an empty reply so the caller falls back', async () => {
    await expect(brain(fake(text(''))).respond(input)).rejects.toThrow();
  });
  it('hides tool calls written as text', () => {
    expect(toReplies('Hi there.\n(show_screen: /a)')).toEqual(['Hi there.']);
  });
  it('builds alternating messages that end with the prospect', () => {
    const m = toMessages([{ role: 'assistant', text: 'hi' }, { role: 'user', text: 'a' }, { role: 'user', text: 'b' }], 'b');
    expect(m.map((x) => x.role)).toEqual(['user']);
  });
  it('flags placeholder keys', () => {
    expect(keyProblem('')).toBeTruthy();
    expect(keyProblem('sk-or-dummy-replace-me')).toBeTruthy();
    expect(keyProblem('sk-or-v1-abc')).toBeNull();
  });
});
