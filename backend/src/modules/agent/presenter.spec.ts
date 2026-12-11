import { SAMPLE_MAP } from '../products/sample-map';
import { catalogFromProduct } from './catalog';
import { runPresenterTurn, type PresenterLlm } from './presenter';

const catalog = catalogFromProduct({ name: 'TaskNest', map: SAMPLE_MAP });

describe('runPresenterTurn', () => {
  it('executes show_screen and ends the turn on the tool result', async () => {
    const llm: PresenterLlm = async () => ({
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: '1',
            type: 'function',
            function: { name: 'show_screen', arguments: '{"screenId":"reminders"}' },
          },
        ],
      },
    });
    const executeTool = jest.fn().mockResolvedValue({
      ok: true,
      speak: 'Reminders — nudge a team before a delivery slips.',
      nextId: 'reminders',
      state: 'paused',
      endTurn: true,
    });
    const out = await runPresenterTurn({
      llm,
      catalog,
      userText: 'show reminders',
      context: { state: 'idle', currentScreenId: 'board', productName: 'TaskNest' },
      executeTool,
    });
    expect(executeTool).toHaveBeenCalledWith('show_screen', { screenId: 'reminders' });
    expect(out.nextId).toBe('reminders');
    expect(out.speak).toMatch(/Reminders/);
  });
});
