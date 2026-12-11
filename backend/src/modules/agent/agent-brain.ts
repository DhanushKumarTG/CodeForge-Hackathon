import type { ProductMap } from '../../database/entities';
import { TOPIC_LABELS, Topic } from '../../common/permissions';

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface BrainInput {
  /** The product being demoed. Optional so the simple rule-based brain can ignore it. */
  productName?: string;
  /** Recent conversation, oldest first. The last turn is usually the prospect's current message. */
  history?: ChatTurn[];
  /** The pages that can be shown in the demo window. */
  screens?: { key: string; label: string }[];
  text: string;
  map: ProductMap;
  currentScreen: string | null;
  prospectName: string;
  unknownStreak: number;
  /** Which topics always need a person, from the company's routing rules. */
  alwaysHuman: Set<string>;
  /** Names of the roles that own each topic, for friendlier wording. */
  roleNames: Partial<Record<Topic, string>>;
}

export type BrainEvent =
  | { type: 'question'; topic?: string; screen?: string; body: string; meta?: Record<string, unknown> }
  | { type: 'confusion'; screen?: string; body: string }
  | { type: 'feature_gap'; body: string; meta?: Record<string, unknown> }
  | { type: 'action'; screen: string; body: string; meta?: Record<string, unknown> }
  | { type: 'note'; body: string; meta?: Record<string, unknown> };

/** How one answer was produced. Stored with the reply so any answer can be explained later. */
export interface BrainTrace {
  brain: 'llm' | 'rules';
  model?: string;
  latencyMs: number;
  rounds?: number;
  inputTokens?: number;
  outputTokens?: number;
  toolCalls?: { name: string; ok: boolean }[];
  /** Why the rule-based brain answered instead of the model. */
  fallbackReason?: string;
}

export interface BrainOutput {
  trace?: BrainTrace;
  replies: string[];
  events: BrainEvent[];
  /** When set, the agent has offered to bring a person in and is waiting for a yes or no. */
  offer?: { topic: Topic };
  intent: string;
}

/**
 * The agent contract: text in, replies and events out. The rule-based brain and the OpenRouter
 * brain both implement it, so calls, handoffs and reports never know which one answered.
 */
export interface AgentBrain {
  respond(input: BrainInput): BrainOutput | Promise<BrainOutput>;
}

/** The topic a message is about, by keywords. Used as a safety net under the language model. */
export function guessTopic(text: string): Topic | null {
  for (const topic of ['pricing', 'security', 'custom_setup', 'existing_account', 'integrations'] as Topic[]) {
    if (TOPIC_KEYWORDS[topic].test(text)) return topic;
  }
  return null;
}

const TOPIC_KEYWORDS: Record<Topic, RegExp> = {
  pricing: /\b(price|prices|pricing|cost|costs|quote|discount|licen[cs]e|licen[cs]ing|per seat|budget|how much|contract|invoice|payment|paid plan|subscription)\b/i,
  security: /\b(security|secure|soc ?2|iso ?27001|gdpr|complian\w*|encrypt\w*|data residency|pen ?test|penetration|audit|privacy|sso)\b/i,
  custom_setup: /\b(custom|customi[sz]e\w*|bespoke|tailor\w*|on[- ]?prem\w*|white[- ]?label|our own process|specific to us|unusual)\b/i,
  existing_account: /\b(existing (customer|account)|my account|our account|renew\w*|already (use|have|a customer)|current (plan|customer)|upgrade)\b/i,
  integrations: /\b(integrat\w*|api|webhook\w*|zapier|salesforce|hubspot|slack|jira|teams|erp|sap|connect (to|with))\b/i,
  missing_feature: /\b(do you (have|support|offer)|can it|is there a|does it (have|support)|roadmap|missing|when will)\b/i,
};

/** Things the sample product does not do. A prospect asking for one is a product signal. */
const GAP_TERMS = ['whatsapp', 'sms', 'voice call', 'mobile app', 'offline', 'gantt', 'time tracking', 'dark mode', 'barcode', 'gps', 'route optimi', 'invoice'];

const CONFUSED = /\b(where (was|is|did)|can'?t find|cannot find|couldn'?t find|confus\w*|didn'?t (get|understand)|don'?t (get|understand)|not sure how|which button|lost|show (me )?(that )?again|go back|too fast|slow(er)? down|what was that)\b/i;
const GREETING = /^(hi|hello|hey|good (morning|afternoon|evening)|namaste)\b/i;
const THANKS = /\b(thanks|thank you|that'?s (all|enough)|great|perfect|looks good|got it)\b/i;
const BYE = /\b(bye|goodbye|see you|end (the )?call|that'?s it|we'?re done)\b/i;
const YES = /^(yes|yeah|yep|sure|ok(ay)?|please|go ahead|do it|sounds good)\b/i;
const NO = /^(no|nope|not now|no thanks|later|maybe later)\b/i;

export function isYes(text: string): boolean {
  return YES.test(text.trim());
}
export function isNo(text: string): boolean {
  return NO.test(text.trim());
}

const HUMAN_WANT = /\b(human|real person|someone from|teammate|team ?mate|representative|sales ?rep|salesperson|sales person|account (exec|manager)|ae\b)\b/i;
const HUMAN_ACTION = /\b(add|bring|invite|connect|get|call|forward|loop in|pull in|need|want|talk to|speak to)\b/i;

/** Maps a direct "bring in a person" request to a routing topic. */
export function handoffTopicFromText(text: string): Topic | null {
  const direct = guessTopic(text);
  if (direct) return direct;
  if (/\b(sales|pricing|quote|cost)\b/i.test(text)) return 'pricing';
  if (HUMAN_WANT.test(text) || (HUMAN_ACTION.test(text) && /\b(team|person|human|sales)\b/i.test(text))) {
    return 'pricing';
  }
  return null;
}

/** Prospect agreed to a teammate, or asked to add one outright (not only a bare "yes"). */
export function wantsTeammateNow(text: string, pendingOffer: boolean): boolean {
  const t = text.trim();
  if (isYes(t) || isNo(t)) return isYes(t);
  if (pendingOffer && /\b(add|bring|invite|please|do it|go ahead|yes)\b/i.test(t)) return true;
  if (HUMAN_ACTION.test(t) && (HUMAN_WANT.test(t) || /\b(sales|human|person|rep|teammate)\b/i.test(t))) return true;
  return false;
}

/** The model said it is inviting or forwarding now, not merely offering to do so later. */
export function agentPromisedImmediateInvite(text: string): boolean {
  return /\b(i'?m|i am)\s+(inviting|forwarding|bringing|adding|connecting)\b/i.test(text)
    || /\b(i'?ll|i will)\s+(invite|forward|bring|add|connect)\b/i.test(text)
    || /\bforward(ing)?\s+(this|your|the)\s+request\b/i.test(text);
}

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9-]+/g) ?? [];
}

/** Best matching feature by keyword hits. Returns null when nothing matches. */
export function matchFeature(text: string, map: ProductMap) {
  const lower = text.toLowerCase();
  const words = new Set(tokenize(text));
  let best: { feature: NonNullable<ProductMap['features']>[number]; score: number } | null = null;
  for (const f of map.features ?? []) {
    let score = 0;
    for (const k of f.keywords) {
      if (k.includes(' ') ? lower.includes(k) : words.has(k)) score += k.length > 4 ? 2 : 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { feature: f, score };
  }
  return best?.feature ?? null;
}

export class RuleBasedBrain implements AgentBrain {
  respond(i: BrainInput): BrainOutput {
    const text = i.text.trim();
    const first = i.prospectName.split(' ')[0] ?? i.prospectName;

    if (CONFUSED.test(text)) {
      const screen = i.currentScreen ?? 'board';
      return {
        intent: 'confusion',
        replies: [`No problem, ${first}. Let me show that again, a little slower.`],
        events: [
          { type: 'confusion', screen, body: text.slice(0, 200) },
          { type: 'action', screen, body: `Shows the ${screen} screen again, more slowly` },
        ],
      };
    }

    const gap = GAP_TERMS.find((g) => text.toLowerCase().includes(g));
    if (gap) {
      return {
        intent: 'feature_gap',
        replies: [
          `Good question. I don’t see ${gap} in the product today.`,
          `Our ${i.roleNames.missing_feature ?? 'product team'} can tell you what is planned. Would you like me to bring them in? They will see a short brief of what we have covered.`,
        ],
        events: [
          { type: 'question', topic: 'missing_feature', body: text.slice(0, 200), meta: { feature: gap } },
          { type: 'feature_gap', body: gap, meta: { feature: gap } },
        ],
        offer: { topic: 'missing_feature' },
      };
    }

    for (const topic of ['pricing', 'security', 'custom_setup', 'existing_account', 'integrations'] as Topic[]) {
      if (TOPIC_KEYWORDS[topic].test(text)) {
        const human = i.alwaysHuman.has(topic) || topic === 'existing_account' || topic === 'integrations';
        const who = i.roleNames[topic] ?? 'a teammate';
        return {
          intent: topic,
          replies: human
            ? [
                `${TOPIC_LABELS[topic]} is best answered by a person. I would rather not guess.`,
                `Our ${who} can help. Shall I bring them into this call? They will see a short brief of what we have covered.`,
              ]
            : [`I can cover that.`],
          events: [{ type: 'question', topic, body: text.slice(0, 200), meta: { feature: TOPIC_LABELS[topic] } }],
          ...(human ? { offer: { topic } } : {}),
        };
      }
    }

    const feature = matchFeature(text, i.map);
    if (feature) {
      return {
        intent: 'feature',
        replies: [`Sure. ${feature.purpose}`, `I’m showing it on screen now. Tell me if you would like to see it another way.`],
        events: [
          { type: 'question', ...(feature.screen ? { screen: feature.screen } : {}), body: text.slice(0, 200), meta: { feature: feature.name } },
          ...(feature.screen ? [{ type: 'action' as const, screen: feature.screen, body: `Opens ${feature.name}` }] : []),
        ],
      };
    }

    if (BYE.test(text)) {
      return { intent: 'goodbye', replies: [`Thanks for your time, ${first}. I’ll send a short recap. You can end the call whenever you like.`], events: [] };
    }
    if (GREETING.test(text)) {
      return { intent: 'greeting', replies: [`Hi ${first}! Ask me anything about the product, or say “show me the board”.`], events: [] };
    }
    if (THANKS.test(text)) {
      return { intent: 'thanks', replies: [`Glad that helped. Would you like to see reminders, filters or approvals next?`], events: [] };
    }

    if (i.unknownStreak >= 1) {
      const who = i.roleNames.custom_setup ?? 'a teammate';
      return {
        intent: 'unknown_again',
        replies: [`I’m still not sure I have that right, and I don’t want to guess. Our ${who} can take it from here. Shall I invite them?`],
        events: [{ type: 'question', topic: 'custom_setup', body: text.slice(0, 200), meta: { feature: 'Unclear question' } }],
        offer: { topic: 'custom_setup' },
      };
    }
    return {
      intent: 'unknown',
      replies: [`I want to get this right. Could you say a bit more? I can show the board, assigning, reminders, filters, approvals and reports.`],
      events: [{ type: 'question', body: text.slice(0, 200), meta: { feature: 'Unclear question' } }],
    };
  }
}
