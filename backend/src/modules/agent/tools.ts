import { z } from 'zod';
import { TOPICS, TOPIC_LABELS, Topic } from '../../common/permissions';
import type { BrainEvent } from './agent-brain';

/** The only things the model can do. Everything else it says is plain text for the prospect. (OpenAI tool format, which OpenRouter uses for every model.) */
export const TOOL_DEFS = [
  {
    type: 'function' as const,
    function: {
      name: 'show_screen',
      description: 'Show one page of the product in the demo window. Use it when the prospect asks to see something, or when you explain a feature that has a page.',
      parameters: {
        type: 'object',
        properties: { screen: { type: 'string', description: 'The key of a page from the list of pages you were given.' } },
        required: ['screen'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'offer_teammate',
      description: 'Offer to add a human teammate to the call. Use it for pricing, security, custom setup, integrations, an existing account, or a feature the product does not have. After using it, end your reply by asking whether they would like the teammate.',
      parameters: { type: 'object', properties: { topic: { type: 'string', enum: [...TOPICS] } }, required: ['topic'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'log_feature_gap',
      description: 'Record a feature the prospect asked for that the product does not have today. Do not use it when you are merely unsure.',
      parameters: { type: 'object', properties: { feature: { type: 'string', description: 'Short name, for example "WhatsApp alerts".' } }, required: ['feature'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'report_confusion',
      description: 'Record that the prospect seems lost or confused, so the team can improve the demo.',
      parameters: { type: 'object', properties: { about: { type: 'string' } }, required: ['about'] },
    },
  },
];

const showScreen = z.object({ screen: z.string().trim().min(1).max(200) });
const offerTeammate = z.object({ topic: z.enum(TOPICS) });
const featureGap = z.object({ feature: z.string().trim().min(2).max(80) });
const confusion = z.object({ about: z.string().trim().min(1).max(200) });

/** What the engine knows that decides whether a tool call is allowed. */
export interface ToolContext {
  screens: { key: string; label: string }[];
  currentScreen: string | null;
}

/** Everything the tool calls of one turn add up to. */
export interface TurnDraft {
  events: BrainEvent[];
  offer?: { topic: Topic };
  shownScreen?: string;
  gap?: string;
}

export interface ToolResult {
  /** Sent back to the model so it can correct itself. */
  content: string;
  isError: boolean;
}

/** Parses the JSON string a model sends as tool arguments. Bad JSON becomes an empty object, which then fails validation with a useful message. */
export function parseArgs(raw: string | undefined): unknown {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Validates one tool call and records its effect on the draft. The model's output is untrusted:
 * a screen it invented or a topic that does not exist is refused, not acted on.
 */
export function applyToolCall(name: string, input: unknown, ctx: ToolContext, draft: TurnDraft): ToolResult {
  const bad = (m: string): ToolResult => ({ content: m, isError: true });
  switch (name) {
    case 'show_screen': {
      const a = showScreen.safeParse(input);
      if (!a.success) return bad('show_screen needs a "screen".');
      const hit = ctx.screens.find((s) => s.key === a.data.screen);
      if (!hit) return bad(`Unknown screen. Valid keys: ${ctx.screens.map((s) => s.key).join(', ') || 'none'}.`);
      draft.shownScreen = hit.key;
      draft.events.push({ type: 'action', screen: hit.key, body: `Opens ${hit.label}` });
      return { content: `Now showing ${hit.label}.`, isError: false };
    }
    case 'offer_teammate': {
      const a = offerTeammate.safeParse(input);
      if (!a.success) return bad(`Unknown topic. Valid topics: ${TOPICS.join(', ')}.`);
      draft.offer = { topic: a.data.topic };
      return { content: `Offer recorded for ${TOPIC_LABELS[a.data.topic]}. End your reply by asking if they want the teammate.`, isError: false };
    }
    case 'log_feature_gap': {
      const a = featureGap.safeParse(input);
      if (!a.success) return bad('log_feature_gap needs a short "feature" name.');
      draft.gap = a.data.feature;
      draft.events.push({ type: 'feature_gap', body: a.data.feature, meta: { feature: a.data.feature } });
      return { content: 'Feature gap recorded.', isError: false };
    }
    case 'report_confusion': {
      const a = confusion.safeParse(input);
      if (!a.success) return bad('report_confusion needs "about".');
      draft.events.push({ type: 'confusion', ...(ctx.currentScreen ? { screen: ctx.currentScreen } : {}), body: a.data.about.slice(0, 200) });
      return { content: 'Noted.', isError: false };
    }
    default:
      return bad(`Unknown tool "${name}".`);
  }
}
