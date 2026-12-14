import type { LearnStage, Product } from "@/lib/types";
import type { ScreenState } from "@/components/visuals/ProductScreen";
import type { Speaker } from "@/components/visuals/CallWindow";

const STAGE_LABELS = [
  "Open and log in",
  "Explore every menu",
  "Understand each page",
  "Write the product map",
  "Plan demo routes",
  "Practise and verify",
] as const;

const PAGE_CHIPS = [
  { title: "Login", url: "/login" },
  { title: "Board", url: "/board" },
  { title: "Team filter", url: "/board?team=dispatch" },
  { title: "Task panel", url: "/tasks/whitefield" },
  { title: "Reports", url: "/reports" },
  { title: "Members", url: "/members" },
  { title: "Settings", url: "/settings" },
];

function pendingStages(): LearnStage[] {
  return STAGE_LABELS.map((label) => ({
    key: label,
    label,
    status: "pending" as const,
  }));
}

export function juryProductDraft(): Product {
  return {
    id: "jury-tasknest",
    name: "TaskNest",
    url: "https://app.tasknest.example",
    demoUsername: "demo@tasknest.example",
    hasDemoSecret: true,
    allowedDomains: ["tasknest.example"],
    pageLimit: 40,
    status: "draft",
    learnProgress: { stage: 0, stages: pendingStages(), pages: [] },
    productMap: { source: "sample", pagesVisited: 0, features: [] },
    learnedAt: null,
    approvedAt: null,
    routes: [],
  };
}

/** Product snapshot for jury learn animation tick (0 = not started, 1..n = in progress, >n = finished). */
export function juryProductAtLearnTick(tick: number): Product {
  const base = juryProductDraft();
  const stages = pendingStages();
  if (tick <= 0) return base;

  if (tick > stages.length) {
    return {
      ...base,
      status: "review",
      learnProgress: {
        stage: stages.length,
        stages: stages.map((s) => ({ ...s, status: "done" as const })),
        pages: PAGE_CHIPS,
      },
      productMap: {
        source: "sample",
        pagesVisited: 7,
        features: [
          {
            name: "Team board filter",
            purpose: "Show work by crew",
            screen: "board_filter",
            keywords: ["team", "dispatch"],
          },
          {
            name: "Task completion",
            purpose: "Close work items",
            screen: "task_panel",
            keywords: ["complete", "task"],
          },
        ],
      },
      learnedAt: new Date().toISOString(),
    };
  }

  const running = tick - 1;
  const nextStages = stages.map((s, i) => {
    if (i < running) return { ...s, status: "done" as const };
    if (i === running) return { ...s, status: "running" as const };
    return { ...s, status: "pending" as const };
  });

  return {
    ...base,
    status: "learning",
    learnProgress: {
      stage: tick,
      stages: nextStages,
      pages: PAGE_CHIPS.slice(0, tick),
    },
  };
}

export type JuryDemoBeat = {
  speaker: Speaker;
  caption: string;
  screen?: ScreenState;
  joining?: boolean;
  joinedSales?: boolean;
};

export const JURY_DEMO_BEATS: JuryDemoBeat[] = [
  {
    speaker: "agent",
    caption: "Hi Priya, I'm MetaMate, an AI assistant for TaskNest. I'll show you the product live.",
  },
  {
    speaker: "agent",
    caption: "Here's the board, filtered to Dispatch.",
    screen: { filtered: true, spot: "filter" },
  },
  {
    speaker: "prospect",
    caption: "Can I see how a task is completed in the field?",
    screen: { filtered: true, spot: "filter" },
  },
  {
    speaker: "agent",
    caption: "This delivery task is what your crew uses day to day.",
    screen: { filtered: true, task: true, spot: "task" },
  },
  {
    speaker: "prospect",
    caption: "What does TaskNest cost for 25 users with a custom approval flow?",
    screen: { filtered: true, task: true, spot: "task" },
  },
  {
    speaker: "agent",
    caption: "I shouldn't guess on commercial terms. Shall I bring in our sales lead?",
    screen: { filtered: true, task: true, spot: "task" },
  },
  { speaker: "prospect", caption: "Yes, please.", screen: { filtered: true, task: true, spot: "task" } },
  {
    speaker: "agent",
    caption: "Sales is joining now with a brief of this call.",
    screen: { filtered: true, task: true, spot: "task" },
    joining: true,
  },
  {
    speaker: "teammate",
    caption: "I've got context on 25 seats and custom approvals—let's walk through options.",
    screen: { filtered: true, task: true, spot: "task" },
    joinedSales: true,
  },
];

export function juryTranscriptEvents(beat: number, handoffJoined: boolean) {
  const events: {
    id: number;
    type: string;
    body: string;
    screen: string | null;
    atSec: number;
    who: string | null;
  }[] = [];
  let id = 1;
  let joinedNote = false;
  for (let i = 0; i <= beat; i++) {
    const b = JURY_DEMO_BEATS[i];
    if (!b) continue;
    if (b.speaker === "teammate" && !handoffJoined) continue;
    if (handoffJoined && b.speaker === "teammate" && !joinedNote) {
      joinedNote = true;
      events.push({
        id: id++,
        type: "handoff",
        body: "Priya Sharma (Sales) joined the call",
        screen: null,
        atSec: i * 8,
        who: null,
      });
    }
    const type =
      b.speaker === "agent"
        ? "agent_said"
        : b.speaker === "teammate"
          ? "teammate_said"
          : "prospect_said";
    events.push({
      id: id++,
      type,
      body: b.caption,
      screen: null,
      atSec: i * 8 + 1,
      who: b.speaker === "teammate" ? "Priya Sharma" : null,
    });
    if (b.joining && !handoffJoined) {
      events.push({
        id: id++,
        type: "handoff",
        body: "Sales lead invited — waiting on My alerts",
        screen: null,
        atSec: i * 8 + 2,
        who: null,
      });
    }
  }
  return events;
}

export function juryScreenAt(beat: number): ScreenState {
  for (let k = beat; k >= 0; k--) {
    const s = JURY_DEMO_BEATS[k]?.screen;
    if (s) return s;
  }
  return {};
}

export const JURY_LEARN_TICKS = STAGE_LABELS.length + 2;