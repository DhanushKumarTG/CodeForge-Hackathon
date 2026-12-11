import { SAMPLE_MAP } from '../products/sample-map';
import { catalogFromProduct, matchScreen, matchWorkflow, primaryWorkflow } from './catalog';

describe('catalogFromProduct', () => {
  it('builds screens and workflows from the product map only', () => {
    const catalog = catalogFromProduct({ name: 'TaskNest', map: SAMPLE_MAP });
    expect(catalog.screens.map((s) => s.id)).toEqual(['board', 'assign', 'reminders', 'filter', 'approvals', 'reports']);
    expect(primaryWorkflow(catalog)?.id).toBe('add-delivery');
    expect(matchScreen('show reminders', catalog)?.id).toBe('reminders');
    expect(matchWorkflow('walk me through filter by my team', catalog)?.id).toBe('filter-team');
  });

  it('does not fall back to a hardcoded S2P or TaskNest catalog', () => {
    const empty = catalogFromProduct({ name: 'Unknown App', url: 'https://s2p.example/admin' });
    expect(empty.screens).toEqual([]);
    expect(empty.workflows).toEqual([]);
  });
});
