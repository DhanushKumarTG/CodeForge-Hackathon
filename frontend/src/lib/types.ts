export type Permission =
  | "entity.read"
  | "entity.manage"
  | "users.read"
  | "users.manage"
  | "roles.manage"
  | "product.read"
  | "product.manage"
  | "routing.manage"
  | "calls.read_all"
  | "calls.read_own"
  | "voice.read"
  | "tickets.manage"
  | "handoff.respond";

export type Availability = "free" | "busy" | "away";

export interface Me {
  id: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string | null;
  department: string | null;
  availability: Availability;
  availabilityNote: string | null;
  roleKeys: string[];
  permissions: Permission[];
  entity: { id: string; name: string; slug: string; plan: Plan; timezone: string };
}
export type Plan = "starter" | "team" | "business";

export interface UserRow {
  id: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string | null;
  department: string | null;
  timezone: string;
  workStart: string;
  workEnd: string;
  languages: string[];
  status: "active" | "inactive";
  availability: Availability;
  availabilityNote: string | null;
  workingNow: boolean;
  lastLoginAt: string | null;
  roles: { id: string; key: string; name: string }[];
}
export interface RoleRow {
  id: string;
  key: string;
  name: string;
  responsibility: string;
  topics: string[];
  canJoinCalls: boolean;
  permissions: string[];
  isBuiltin: boolean;
  userCount: number;
}
export interface RolesResponse {
  roles: RoleRow[];
  permissions: Record<string, string>;
  topics: Record<string, string>;
}

export interface Entity {
  id: string;
  slug: string;
  name: string;
  website: string | null;
  industry: string | null;
  plan: Plan;
  timezone: string;
  workStart: string;
  workEnd: string;
  defaultLanguage: string;
  createdAt: string;
  limits: { seats: number; demoMinutes: number };
  usage: { seats: number; demoMinutes: number; products: number; callsThisMonth: number };
}

export interface RoutingRule {
  topic: string;
  label: string;
  roleId: string | null;
  roleName: string | null;
  backupRoleId: string | null;
  backupName: string | null;
  alwaysHuman: boolean;
}

export interface LearnStage {
  key: string;
  label: string;
  status: "pending" | "running" | "done" | "failed";
  detail?: string;
}
export interface ProductRouteRow {
  id: string;
  name: string;
  persona: string;
  steps: string[];
  status: "passed" | "failed" | "avoid";
  note: string | null;
}
export interface Product {
  id: string;
  name: string;
  url: string;
  demoUsername: string | null;
  hasDemoSecret: boolean;
  allowedDomains: string[];
  pageLimit: number;
  status: "draft" | "learning" | "review" | "approved" | "failed";
  learnProgress: {
    stage: number;
    stages: LearnStage[];
    error?: string;
    pages?: { title: string; url: string }[];
  };
  productMap: {
    source?: "crawled" | "sample";
    pagesVisited?: number;
    features?: { name: string; purpose: string; screen?: string; keywords: string[] }[];
    workflows?: { name: string; steps: string[] }[];
    vocabulary?: { use: string; avoid: string }[];
    avoid?: string[];
  };
  learnedAt: string | null;
  approvedAt: string | null;
  routes: ProductRouteRow[];
}

export interface CallListItem {
  id: string;
  prospectName: string;
  prospectCompany: string | null;
  product: string;
  mode: string;
  status: string;
  startedAt: string | null;
  createdAt: string;
  durationSec: number | null;
  summary: string | null;
  nextStep: string | null;
  rating: number | null;
  isSample: boolean;
  questions: number;
  confusions: number;
  gaps: number;
  joinedBy: string | null;
}
export interface CallStats {
  totalCalls: number;
  liveNow: number;
  endedCalls: number;
  avgDurationSec: number;
  humanJoinRate: number;
  satisfaction: number | null;
  questions: number;
  confusions: number;
  featureGaps: number;
  callsByDay: { day: string; label: string; calls: number }[];
  topTopics: { topic: string; label: string; count: number }[];
}
export interface Report {
  counts: {
    questions: number;
    confusions: number;
    handoffs: number;
    featureGaps: number;
    actions: number;
  };
  asked: { atSec: number; text: string; topic: string | null }[];
  confused: { atSec: number; text: string; screen: string | null }[];
  gaps: { atSec: number; feature: string }[];
  covered: string[];
  timeline: {
    atSec: number;
    type: "question" | "confusion" | "handoff" | "feature_gap";
    label: string;
  }[];
}
/** The post-call report. Every item carries the second of the call it comes from. */
export interface Insights {
  summary: string[];
  interestScore: { value: number; reason: string; evidence: number[] };
  questions: {
    atSec: number;
    text: string;
    topic: string | null;
    answeredBy: "agent" | "human" | "unanswered";
  }[];
  confusionPoints: { atSec: number; screen: string | null; note: string }[];
  objections: { atSec: number; text: string; severity: "low" | "medium" | "high" }[];
  featureRequests: { atSec: number; feature: string; note: string }[];
  handoffs: { atSec: number; reason: string; who: string | null }[];
  productActions: { action: string; why: string; evidence: number[] }[];
  followUpEmail: { subject: string; body: string };
  by: "model" | "rules";
  model?: string;
  generatedAt: string;
  note?: string;
}

export interface CallDetail {
  call: {
    id: string;
    prospectName: string;
    prospectEmail: string;
    prospectCompany: string | null;
    goal: string | null;
    product: string;
    mode: string;
    status: string;
    startedAt: string | null;
    durationSec: number | null;
    summary: string | null;
    nextStep: string | null;
    rating: number | null;
    isSample: boolean;
  };
  report: Report;
  /** Written by the Insights agent after the call ends. Null until it is ready. */
  insights: Insights | null;
  handoffs: {
    id: string;
    topic: string;
    topicLabel: string;
    status: string;
    attempt: number;
    person: string | null;
    role: string | null;
    invitedAt: string;
    bookedSlot: string | null;
  }[];
  transcript: { id: number; atSec: number; type: string; body: string; who: string | null }[];
}

export interface Voice {
  gaps: { feature: string; asks: number; calls: number; lastAsked: string; prospects: string[] }[];
  confusing: { screen: string; label: string; count: number; share: number }[];
  topics: { topic: string; label: string; count: number }[];
  recent: {
    id: number;
    text: string;
    topic: string | null;
    at: string;
    prospect: string;
    company: string | null;
  }[];
}
export interface Ticket {
  id: string;
  title: string;
  body: string;
  source: Record<string, unknown>;
  status: "draft" | "open" | "closed";
  author: string | null;
  createdAt: string;
}

export interface DemoEvent {
  id: number;
  type: string;
  body: string;
  screen: string | null;
  atSec: number;
  who: string | null;
  stage?: string | null;
}
export interface DemoState {
  call: {
    status: "lobby" | "live" | "ended";
    mode: "solo" | "team";
    prospectName: string;
    goal: string | null;
    startedAt: string | null;
    endedAt: string | null;
  };
  product: { name: string; url: string | null; remote?: boolean };
  agent?: {
    status: string;
    speaking: boolean;
    paused: boolean;
    navigatorReady: boolean;
    hasFrame: boolean;
    frameAt: number | null;
    ttsId: string | null;
    ttsIds?: string[];
    lastSpoken: string | null;
    lastError: string | null;
    presenter: "llm" | "rules";
    stt: boolean;
    tts: boolean;
  };
  entity: { name: string };
  screen: string;
  /** What MetaMate is pointing at right now, if anything. */
  pointer?: { id: number; label: string } | null;
  screens: { key: string; label: string }[];
  events: DemoEvent[];
  lastId: number;
  offer: { topic: string; label: string } | null;
  handoff: {
    status: "invited" | "joined" | "booked" | "completed";
    name: string | null;
    role: string | null;
    slot: string | null;
    secondsLeft: number | null;
  } | null;
  recap: {
    summary: string;
    nextStep: string | null;
    durationSec: number;
    rating: number | null;
    covered: { key: string; label: string }[];
    questions: string[];
    counts: Report["counts"];
  } | null;
}

/** The short form shown right after leaving a call. Mirrors the backend feedbackSchema. */
export interface CallFeedbackInput {
  stars: number;
  narrativeSound: "natural" | "awkward" | "clear" | "hard_to_follow";
  phraseReaction: "fast" | "slow" | "about_right";
  wouldRecommend?: boolean;
  foundUseful?: boolean;
  comment?: string;
}

export interface InboxItem {
  id: string;
  callId: string;
  topic: string;
  topicLabel: string;
  status: string;
  prospectName: string;
  prospectCompany: string | null;
  callStatus: string;
  invitedAt: string;
  bookedSlot: string | null;
  secondsLeft: number | null;
}
export interface HandoffDetail {
  id: string;
  status: string;
  /** The prospect's meeting link, once this teammate has joined a call held in a meeting room. */
  meetingToken: string | null;
  topic: string;
  topicLabel: string;
  secondsLeft: number | null;
  callStatus: string;
  product: string;
  productUrl: string | null;
  brief: {
    prospect: { name: string; email: string; company: string | null; goal: string | null };
    asked: { text: string }[];
    confused: { screen: string | null; text: string }[];
    gaps: { feature: string }[];
    covered: string[];
    recent: { from: string; text: string }[];
  };
  screen: string;
  screens: { key: string; label: string }[];
  events: DemoEvent[];
  lastId: number;
  whisper: { tone: "tip" | "watch" | "gap"; text: string }[];
}

export interface AgentStatus {
  mode: "llm" | "rules";
  reason: string | null;
  model: string | null;
}

export interface AgentTrace {
  brain: "llm" | "rules";
  model?: string;
  latencyMs: number;
  rounds?: number;
  inputTokens?: number;
  outputTokens?: number;
  toolCalls?: { name: string; ok: boolean }[];
  fallbackReason?: string;
}

export interface AgentTryResult {
  replies: string[];
  intent: string;
  offer?: { topic: string };
  events: { type: string; topic?: string; screen?: string; body?: string }[];
  trace?: AgentTrace;
  status: AgentStatus;
}
