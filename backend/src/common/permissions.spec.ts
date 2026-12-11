import { canGrant } from './permissions';
import { BUILTIN_ROLES } from '../modules/roles/builtin-roles';

describe('canGrant', () => {
  const role = (k: string) => BUILTIN_ROLES.find((r) => r.key === k)!.permissions;

  it('lets Owner and Admin assign every non-owner built-in role', () => {
    for (const actor of ['owner', 'admin']) {
      for (const r of BUILTIN_ROLES.filter((x) => x.key !== 'owner')) {
        expect(r.permissions.filter((p) => !canGrant(role(actor), p))).toEqual([]);
      }
    }
  });

  it('still blocks real escalation', () => {
    expect(canGrant(role('admin'), 'entity.manage')).toBe(false);
    expect(canGrant(['users.manage'], 'handoff.respond')).toBe(false);
    expect(canGrant(['users.manage'], 'calls.read_own')).toBe(false);
  });
});
