import type { ProductMap } from '../../database/entities';

/** Screens the demo agent can show on the shared screen. Matches the front-end screen renderer. */
export const DEMO_SCREENS = ['board', 'assign', 'reminders', 'filter', 'approvals', 'reports'] as const;
export type DemoScreen = (typeof DEMO_SCREENS)[number];

/** Product map for the sample product, TaskNest. Everything here is fictional. */
export const SAMPLE_MAP: ProductMap = {
  source: 'sample',
  pagesVisited: 12,
  features: [
    { name: 'Delivery board', purpose: 'See every delivery as a card by status: To do, In progress, Done.', screen: 'board', keywords: ['board', 'card', 'cards', 'status', 'kanban', 'track', 'tracking', 'overview', 'spreadsheet', 'spreadsheets'] },
    { name: 'Assign to a team', purpose: 'Give a card to a team or person so everyone knows who owns it.', screen: 'assign', keywords: ['assign', 'owner', 'ownership', 'team', 'responsible', 'dispatch', 'allocate'] },
    { name: 'Reminders', purpose: 'Set a reminder on a card so nothing is missed.', screen: 'reminders', keywords: ['reminder', 'reminders', 'alert', 'alerts', 'notification', 'notifications', 'deadline', 'missed', 'late'] },
    { name: 'Team filter', purpose: 'Show only the cards that belong to one team.', screen: 'filter', keywords: ['filter', 'filters', 'my team', 'only my', 'search', 'find'] },
    { name: 'Manager approval', purpose: 'Send a card for manager approval before it can be closed.', screen: 'approvals', keywords: ['approval', 'approvals', 'approve', 'sign-off', 'signoff', 'manager', 'workflow'] },
    { name: 'Reports', purpose: 'See how many deliveries closed on time, by team and by week.', screen: 'reports', keywords: ['report', 'reports', 'analytics', 'dashboard', 'metrics', 'kpi'] },
  ],
  workflows: [
    { id: 'add-delivery', name: 'Add a delivery, assign it and set a reminder', steps: ['Open the board', 'Add a card', 'Assign it to the dispatch team', 'Set a reminder'] },
    { id: 'filter-team', name: 'Filter by my team', steps: ['Open the board', 'Choose the team filter', 'See only that team’s cards'] },
    { id: 'send-for-approval', name: 'Send for approval and approve', steps: ['Open a card', 'Send for approval', 'Manager approves', 'Card closes'] },
  ],
  vocabulary: [
    { use: 'card', avoid: 'ticket' },
    { use: 'team space', avoid: 'project' },
  ],
  avoid: ['Approval flow (failed practice run)'],
};

export const SAMPLE_ROUTES = [
  { name: 'Track deliveries in one place', persona: 'Operations lead', steps: ['board', 'assign', 'reminders'], status: 'passed' as const, note: null },
  { name: 'See only my team', persona: 'Operations lead', steps: ['board', 'filter'], status: 'passed' as const, note: null },
  { name: 'Weekly performance', persona: 'Manager', steps: ['reports'], status: 'passed' as const, note: null },
  { name: 'Close a delivery with sign-off', persona: 'Manager', steps: ['board', 'approvals'], status: 'avoid' as const, note: 'Failed the practice run. Offer a teammate instead of showing it live.' },
];
