/** Every permission the API can check. Roles carry a list of these. */
export const PERMISSIONS = [
  'entity.read',
  'entity.manage',
  'users.read',
  'users.manage',
  'roles.manage',
  'product.read',
  'product.manage',
  'routing.manage',
  'calls.read_all',
  'calls.read_own',
  'voice.read',
  'tickets.manage',
  'handoff.respond',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  'entity.read': 'View the company profile and plan',
  'entity.manage': 'Edit the company profile and plan',
  'users.read': 'View users',
  'users.manage': 'Add, edit and deactivate users',
  'roles.manage': 'Create and edit roles',
  'product.read': 'View product setup and learning results',
  'product.manage': 'Set up products and run learning',
  'routing.manage': 'Edit handoff routing rules',
  'calls.read_all': 'View every call and report',
  'calls.read_own': 'View calls the person joined',
  'voice.read': 'View Product Voice insights',
  'tickets.manage': 'Draft and manage product tickets',
  'handoff.respond': 'Answer handoff alerts and join calls',
};

export const TOPICS = [
  'pricing',
  'integrations',
  'missing_feature',
  'existing_account',
  'security',
  'custom_setup',
] as const;
export type Topic = (typeof TOPICS)[number];

export const TOPIC_LABELS: Record<Topic, string> = {
  pricing: 'Pricing and terms',
  integrations: 'Integrations',
  missing_feature: 'A missing feature',
  existing_account: 'An existing account',
  security: 'Security and compliance',
  custom_setup: 'Custom setup',
};

/** Permissions that can never be delegated — the actor must hold them directly. */
const MUST_HOLD = new Set<Permission>(['entity.manage']);

/** Call-handling permissions user managers may assign without holding them personally. */
const DELEGATABLE = new Set<Permission>(['calls.read_own', 'handoff.respond']);

/** Whether an actor may put `target` on a role they assign or edit (blocks privilege escalation). */
export function canGrant(actor: Permission[], target: Permission): boolean {
  if (actor.includes(target)) return true;
  if (target === 'calls.read_own' && actor.includes('calls.read_all')) return true;
  if (MUST_HOLD.has(target)) return false;
  if (
    DELEGATABLE.has(target) &&
    actor.includes('users.manage') &&
    actor.includes('roles.manage')
  ) {
    return true;
  }
  return false;
}
