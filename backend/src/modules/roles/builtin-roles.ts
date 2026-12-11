import { Permission, Topic } from '../../common/permissions';

export interface BuiltinRole {
  key: string;
  name: string;
  responsibility: string;
  topics: Topic[];
  canJoinCalls: boolean;
  permissions: Permission[];
}

export const BUILTIN_ROLES: BuiltinRole[] = [
  {
    key: 'owner',
    name: 'Owner',
    responsibility: 'Holds the subscription. Manages plan and billing and creates Admins.',
    topics: [],
    canJoinCalls: true,
    permissions: [
      'entity.read',
      'entity.manage',
      'users.read',
      'users.manage',
      'roles.manage',
      'product.read',
      'product.manage',
      'routing.manage',
      'calls.read_all',
      'voice.read',
      'tickets.manage',
      'handoff.respond',
    ],
  },
  {
    key: 'admin',
    name: 'Admin',
    responsibility: 'Sets up users, roles, products, routing rules and tools. Reviews reports.',
    topics: [],
    canJoinCalls: true,
    permissions: [
      'entity.read',
      'users.read',
      'users.manage',
      'roles.manage',
      'product.read',
      'product.manage',
      'routing.manage',
      'calls.read_all',
      'voice.read',
      'tickets.manage',
      'handoff.respond',
    ],
  },
  {
    key: 'sales',
    name: 'Sales Rep',
    responsibility: 'Pricing, discounts, proposals, buying intent and next steps after a demo.',
    topics: ['pricing'],
    canJoinCalls: true,
    permissions: ['calls.read_own', 'handoff.respond', 'product.read'],
  },
  {
    key: 'business_analyst',
    name: 'Business Analyst',
    responsibility: 'Understands the prospect process and custom needs, and judges fit.',
    topics: ['integrations', 'custom_setup'],
    canJoinCalls: true,
    permissions: ['calls.read_own', 'handoff.respond', 'product.read'],
  },
  {
    key: 'account_manager',
    name: 'Account Manager',
    responsibility: 'Existing customers, renewals and expansion.',
    topics: ['existing_account'],
    canJoinCalls: true,
    permissions: ['calls.read_own', 'handoff.respond', 'product.read'],
  },
  {
    key: 'product_manager',
    name: 'Product Manager',
    responsibility: 'Roadmap, missing features and bugs. Reads Product Voice and drafts tickets.',
    topics: ['missing_feature'],
    canJoinCalls: true,
    permissions: [
      'calls.read_all',
      'handoff.respond',
      'product.read',
      'voice.read',
      'tickets.manage',
    ],
  },
  {
    key: 'operations',
    name: 'Operations',
    responsibility: 'Onboarding, security, deployment and support questions.',
    topics: ['security'],
    canJoinCalls: true,
    permissions: ['calls.read_own', 'handoff.respond', 'product.read'],
  },
  {
    key: 'viewer',
    name: 'Viewer',
    responsibility: 'Reads reports. Cannot change anything.',
    topics: [],
    canJoinCalls: false,
    permissions: ['entity.read', 'product.read', 'calls.read_all', 'voice.read'],
  },
];

export interface DefaultRoute {
  topic: Topic;
  role: string;
  backup: string;
  alwaysHuman: boolean;
}

export const DEFAULT_ROUTES: DefaultRoute[] = [
  { topic: 'pricing', role: 'sales', backup: 'account_manager', alwaysHuman: true },
  { topic: 'integrations', role: 'business_analyst', backup: 'product_manager', alwaysHuman: false },
  { topic: 'missing_feature', role: 'product_manager', backup: 'business_analyst', alwaysHuman: false },
  { topic: 'existing_account', role: 'account_manager', backup: 'sales', alwaysHuman: false },
  { topic: 'security', role: 'operations', backup: 'admin', alwaysHuman: true },
  { topic: 'custom_setup', role: 'business_analyst', backup: 'sales', alwaysHuman: true },
];
