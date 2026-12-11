import { TOPIC_LABELS } from '../../common/permissions';
import { AgentBrain, BrainEvent, BrainInput, BrainOutput, BrainTrace, ChatTurn, guessTopic } from './agent-brain';
import type { ChatClient, OrMessage } from './openrouter.client';
import { buildSystemPrompt } from './prompt';
import { applyToolCall, parseArgs, TOOL_DEFS, TurnDraft } from './tools';

export interface LlmBrainOptions {
  model: string;
  fallbackModels?: string[];
  /** 0 means no cap. */
  maxTokens: number;
  /** Model calls per turn: one to answer, more only when it used tools and must finish. */
  maxRounds?: number;
  temperature?: number;
  reasoningEffort?: 'low' | 'medium' | 'high';
  /** Receives the full prompt and tool calls of each turn. Off in production. */
  debug?: (line: string) => void;
}

const MAX_REPLY_PARTS = 5;
const MAX_REPLY_CHARS = 1100;

/** Alternating user/assistant messages that end with the prospect's current message. */
export function toMessages(history: ChatTurn[] | undefined, text: string): OrMessage[] {
  const turns = [...(history ?? [])];
  const last = turns[turns.length - 1];
  if (!last || last.role !== 'user' || last.text.trim() !== text.trim()) turns.push({ role: 'user', text });
  const out: ChatTurn[] = [];
  for (const t of turns) {
    const body = t.text.trim();
    if (!body) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === t.role) prev.text += `\n${body}`;
    else out.push({ role: t.role, text: body });
  }
  while (out.length && out[0]!.role !== 'user') out.shift();
  return out.map((t) => ({ role: t.role, content: t.text }));
}

/** Splits the model's text into short chat bubbles and strips markdown. */
export function toReplies(text: string): string[] {
  return text
    .split(/\n+/)
    // Some models write a tool call as text, for example "(show_screen: /)". It must never reach the prospect.
    .filter((p) => !/^\(?\s*(show_?screen|offer_?teammate|log_?feature_?gap|report_?confusion)\b/i.test(p.trim()))
    .map((p) => p.replace(/[*_`#>]/g, '').trim())
    .filter(Boolean)
    .slice(0, MAX_REPLY_PARTS)
    .map((p) => (p.length > MAX_REPLY_CHARS ? `${p.slice(0, MAX_REPLY_CHARS - 1)}…` : p));
}

/**
 * The presenter agent. A language model (any model on OpenRouter) writes the replies and chooses
 * tools to show pages or bring in a person. This class checks every tool call, adds a deterministic
 * safety net for topics that must reach a person, and records a trace of how the answer was made.
 * It throws on any failure so the caller can fall back to the rule-based brain.
 */
export class LlmBrain implements AgentBrain {
  constructor(
    private readonly client: ChatClient,
    private readonly opt: LlmBrainOptions,
  ) {}

  async respond(input: BrainInput): Promise<BrainOutput> {
    const started = Date.now();
    const system = buildSystemPrompt(input);
    const messages: OrMessage[] = [{ role: 'system', content: system }, ...toMessages(input.history, input.text)];
    const screens = input.screens ?? [];
    const draft: TurnDraft = { events: [] };
    const trace: BrainTrace = { brain: 'llm', model: this.opt.model, latencyMs: 0, rounds: 0, inputTokens: 0, outputTokens: 0, toolCalls: [] };
    const texts: string[] = [];
    const maxRounds = this.opt.maxRounds ?? 3;
    this.opt.debug?.(`system prompt (${system.length} chars)\n${system}`);

    for (let round = 0; round < maxRounds; round++) {
      const res = await this.client.chat({
        model: this.opt.model,
        ...(this.opt.fallbackModels?.length ? { models: [this.opt.model, ...this.opt.fallbackModels] } : {}),
        messages,
        tools: TOOL_DEFS,
        ...(this.opt.maxTokens > 0 ? { max_tokens: this.opt.maxTokens } : {}),
        temperature: this.opt.temperature ?? 0.3,
        reasoning: { effort: this.opt.reasoningEffort ?? 'low' },
      });
      const msg = res.choices[0]?.message;
      if (!msg) throw new Error('The model returned no choices');
      trace.rounds = round + 1;
      trace.model = res.model ?? this.opt.model;
      trace.inputTokens! += res.usage?.prompt_tokens ?? 0;
      trace.outputTokens! += res.usage?.completion_tokens ?? 0;

      if (msg.content?.trim()) texts.push(msg.content);
      const calls = msg.tool_calls ?? [];
      if (!calls.length) break;

      messages.push({ role: 'assistant', content: msg.content ?? null, tool_calls: calls });
      for (const c of calls) {
        const args = parseArgs(c.function.arguments);
        const r = applyToolCall(c.function.name, args, { screens, currentScreen: input.currentScreen }, draft);
        trace.toolCalls!.push({ name: c.function.name, ok: !r.isError });
        this.opt.debug?.(`tool ${c.function.name} ${c.function.arguments} -> ${r.isError ? 'REFUSED ' : ''}${r.content}`);
        messages.push({ role: 'tool', tool_call_id: c.id, content: r.content });
      }
    }

    // Models sometimes say "let me show you" and forget the tool. Make them do what they said.
    // The voice reads the reply while the window changes, so the window must always match what is being explained:
    // when the prospect asks about the product and no page was opened, open the best matching one.
    const talksAboutProduct = input.text.trim().length > 12 && !/^(hi|hello|hey|thanks|thank you|ok|okay|yes|no|bye)\b/i.test(input.text.trim());
    if (!draft.shownScreen && !draft.offer && screens.length && (talksAboutProduct || /\b(show you|showing|let me show|here is|here's|take a look|have a look)\b/i.test(texts.join(' ')))) {
      try {
        const res = await this.client.chat({
          model: this.opt.model,
          messages: [...messages, { role: 'assistant', content: texts.join('\n') }, { role: 'user', content: 'Now call show_screen for the page that best matches what the prospect asked and what you just explained. If the page already open is the best match, show that one.' }],
          tools: TOOL_DEFS.filter((t) => (t as { function: { name: string } }).function.name === 'show_screen'),
          tool_choice: { type: 'function', function: { name: 'show_screen' } },
          temperature: 0,
          reasoning: { effort: 'low' },
        });
        trace.inputTokens! += res.usage?.prompt_tokens ?? 0;
        trace.outputTokens! += res.usage?.completion_tokens ?? 0;
        for (const c of res.choices[0]?.message.tool_calls ?? []) {
          const r = applyToolCall(c.function.name, parseArgs(c.function.arguments), { screens, currentScreen: input.currentScreen }, draft);
          trace.toolCalls!.push({ name: `${c.function.name} (nudged)`, ok: !r.isError });
        }
      } catch {
        /* the reply is still fine without the page */
      }
    }

    // Safety net: some topics must reach a person, whatever the model decided.
    const topic = guessTopic(input.text);
    if (!draft.offer && topic && (input.alwaysHuman.has(topic) || topic === 'existing_account' || topic === 'integrations')) draft.offer = { topic };

    const replies = toReplies(texts.join('\n'));
    if (!replies.length) throw new Error('The model returned no text');
    if (draft.offer && !replies[replies.length - 1]!.includes('?')) {
      replies.push(`Shall I bring in ${input.roleNames[draft.offer.topic] ?? 'a teammate'}? They will see a short brief of what we have covered.`);
    }

    const label = draft.gap ?? screens.find((s) => s.key === draft.shownScreen)?.label ?? (draft.offer ? TOPIC_LABELS[draft.offer.topic] : 'General question');
    const question: BrainEvent = {
      type: 'question',
      ...(draft.offer ? { topic: draft.offer.topic } : {}),
      ...(draft.shownScreen ? { screen: draft.shownScreen } : {}),
      body: input.text.slice(0, 200),
      meta: { feature: label },
    };
    trace.latencyMs = Date.now() - started;
    return {
      replies,
      events: [question, ...draft.events],
      ...(draft.offer ? { offer: draft.offer } : {}),
      intent: draft.offer ? draft.offer.topic : draft.gap ? 'feature_gap' : draft.shownScreen ? 'feature' : 'answer',
      trace,
    };
  }
}
