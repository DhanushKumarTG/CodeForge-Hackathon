import type { CallListItem, CallStats, Entity, RoleRow, RoutingRule, UserRow } from "@/lib/types";

export const JURY_APP_WORKSPACE = { name: "Acme Dispatch", slug: "acme-dispatch" };

function last14Days(): CallStats["callsByDay"] {
  const out: CallStats["callsByDay"] = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const label = d.toLocaleDateString(undefined, { weekday: "short" });
    const day = d.toISOString().slice(0, 10);
    out.push({ day, label, calls: [2, 4, 3, 5, 2, 1, 4, 6, 3, 4, 5, 2, 3, 4][i]! });
  }
  return out;
}

export const juryDashboardStats: CallStats = {
  totalCalls: 47,
  liveNow: 1,
  endedCalls: 44,
  avgDurationSec: 1188,
  humanJoinRate: 68,
  satisfaction: 82,
  questions: 312,
  confusions: 41,
  featureGaps: 18,
  callsByDay: last14Days(),
  topTopics: [
    { topic: "pricing", label: "Pricing", count: 54 },
    { topic: "approvals", label: "Approvals", count: 41 },
    { topic: "field_tasks", label: "Field tasks", count: 38 },
    { topic: "integrations", label: "Integrations", count: 22 },
  ],
};

const isoDaysAgo = (days: number, hour = 11) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
};

export const juryCallsList: CallListItem[] = [
  {
    id: "call-priya",
    prospectName: "Priya Sharma",
    prospectCompany: "Acme Dispatch",
    product: "TaskNest",
    mode: "team",
    status: "ended",
    startedAt: isoDaysAgo(0, 10),
    createdAt: isoDaysAgo(0, 10),
    durationSec: 1420,
    summary: "Board filter and approvals",
    joinedBy: "Ravi Kumar",
    isSample: false,
    questions: 14,
    confusions: 1,
    gaps: 0,
    nextStep: "Book follow-up",
    rating: 1,
  },
  {
    id: "call-anon-live",
    prospectName: "Jordan Lee",
    prospectCompany: "Northwind Logistics",
    product: "TaskNest",
    mode: "solo",
    status: "live",
    startedAt: isoDaysAgo(0, 14),
    createdAt: isoDaysAgo(0, 14),
    durationSec: null,
    summary: null,
    joinedBy: null,
    isSample: false,
    questions: 3,
    confusions: 0,
    gaps: 0,
    nextStep: null,
    rating: null,
  },
  {
    id: "call-sample",
    prospectName: "Sample prospect",
    prospectCompany: "Demo workspace",
    product: "TaskNest",
    mode: "team",
    status: "ended",
    startedAt: isoDaysAgo(2),
    createdAt: isoDaysAgo(2),
    durationSec: 890,
    summary: "Intro tour",
    joinedBy: null,
    isSample: true,
    questions: 6,
    confusions: 0,
    gaps: 0,
    nextStep: "Email recap",
    rating: null,
  },
  {
    id: "call-marta",
    prospectName: "Marta Kovacs",
    prospectCompany: "Helios Field",
    product: "TaskNest",
    mode: "team",
    status: "ended",
    startedAt: isoDaysAgo(5),
    createdAt: isoDaysAgo(5),
    durationSec: 2105,
    summary: "Security and SSO",
    joinedBy: "Ravi Kumar",
    isSample: false,
    questions: 22,
    confusions: 2,
    gaps: 1,
    nextStep: "Security review",
    rating: 1,
  },
];

export const juryVoiceMock = {
  topics: [
    { label: "Approvals workflow", count: 48 },
    { label: "Mobile offline mode", count: 31 },
    { label: "SSO / SAML", count: 19 },
    { label: "Custom fields", count: 14 },
  ],
  gaps: [
    { feature: "SAP connector", count: 12 },
    { feature: "Bulk import", count: 8 },
  ],
  confusing: [
    { moment: "Board vs. task panel", count: 22 },
    { moment: "Role permissions", count: 9 },
  ],
  tickets: [
    { id: "t1", title: "Clarify approval SLAs in demo", status: "draft" as const },
    { id: "t2", title: "Offline sync FAQ", status: "draft" as const },
  ],
};

export const juryRoutingRules: RoutingRule[] = [
  {
    topic: "pricing",
    label: "Pricing and packaging",
    roleId: "role-sales",
    backupRoleId: "role-owner",
    alwaysHuman: true,
    roleName: "Sales",
    backupName: "Owner",
  },
  {
    topic: "security",
    label: "Security and compliance",
    roleId: "role-sec",
    backupRoleId: null,
    alwaysHuman: true,
    roleName: "Security",
    backupName: null,
  },
  {
    topic: "product_depth",
    label: "Deep product questions",
    roleId: "role-cs",
    backupRoleId: "role-sales",
    alwaysHuman: false,
    roleName: "Customer success",
    backupName: "Sales",
  },
];

export const juryUsersList: UserRow[] = [
  {
    id: "u1",
    fullName: "Ravi Kumar",
    username: "ravi.sales",
    email: "ravi@acmedispatch.example",
    mobile: "+91 98xxx",
    department: "Sales",
    timezone: "Asia/Kolkata",
    workStart: "09:00",
    workEnd: "18:00",
    languages: ["English", "Hindi"],
    status: "active",
    availability: "free",
    availabilityNote: null,
    workingNow: true,
    lastLoginAt: isoDaysAgo(0),
    roles: [{ id: "role-sales", key: "sales", name: "Sales" }],
  },
  {
    id: "u2",
    fullName: "Anita Mehta",
    username: "anita.cs",
    email: "anita@acmedispatch.example",
    mobile: null,
    department: "Success",
    timezone: "Asia/Kolkata",
    workStart: "10:00",
    workEnd: "19:00",
    languages: ["English"],
    status: "active",
    availability: "busy",
    availabilityNote: "On a demo",
    workingNow: true,
    lastLoginAt: isoDaysAgo(1),
    roles: [{ id: "role-cs", key: "customer_success", name: "Customer success" }],
  },
];

export const juryRolesList: RoleRow[] = [
  {
    id: "role-owner",
    key: "owner",
    name: "Owner",
    responsibility: "Runs the workspace and billing.",
    topics: ["pricing", "contracts"],
    canJoinCalls: true,
    permissions: ["entity.manage", "users.manage", "routing.manage"],
    isBuiltin: true,
    userCount: 1,
  },
  {
    id: "role-sales",
    key: "sales",
    name: "Sales",
    responsibility: "Joins demos for commercial questions.",
    topics: ["pricing", "procurement"],
    canJoinCalls: true,
    permissions: ["handoff.respond", "calls.read_all"],
    isBuiltin: false,
    userCount: 3,
  },
  {
    id: "role-cs",
    key: "customer_success",
    name: "Customer success",
    responsibility: "Deep product walkthroughs.",
    topics: ["product_depth", "onboarding"],
    canJoinCalls: true,
    permissions: ["handoff.respond", "product.read"],
    isBuiltin: false,
    userCount: 2,
  },
];

export const juryEntityMock: Entity = {
  id: "ent-jury",
  slug: JURY_APP_WORKSPACE.slug,
  name: JURY_APP_WORKSPACE.name,
  website: "https://acmedispatch.example",
  industry: "Logistics",
  plan: "team",
  timezone: "Asia/Kolkata",
  workStart: "09:00",
  workEnd: "18:00",
  defaultLanguage: "English",
  createdAt: isoDaysAgo(120),
  limits: { seats: 20, demoMinutes: 500 },
  usage: { seats: 8, demoMinutes: 214, products: 1, callsThisMonth: 47 },
};