import { SAMPLE_MAP } from '../products/sample-map';
import { catalogFromProduct } from './catalog';
import { parseIntent } from './intent';

const catalog = catalogFromProduct({ name: 'TaskNest', map: SAMPLE_MAP });

describe('parseIntent', () => {
  it('maps show commands to a screen', () => {
    expect(parseIntent('show me reminders', catalog)).toEqual({ type: 'goto', screenId: 'reminders' });
  });

  it('maps pause and quit', () => {
    expect(parseIntent('pause', catalog).type).toBe('pause');
    expect(parseIntent('end the demo', catalog).type).toBe('quit');
  });

  it('maps process language to a workflow from the map', () => {
    expect(parseIntent('how do I filter by my team', catalog)).toEqual({ type: 'workflow', workflowId: 'filter-team' });
  });
});
