import { Catalog, knowledgeBlock, longLine, screenIds, workflowIds } from './catalog';

export type PresenterState = 'idle' | 'touring' | 'paused' | 'stopped';

export interface PresenterContext {
  state: PresenterState;
  currentScreenId: string | null;
  activeWorkflowId?: string | null;
  lastError?: string | null;
  productName: string;
}

export interface ToolResult {
  ok: boolean;
  error?: string;
  state?: PresenterState;
  nextId?: string;
  quit?: boolean;
  speak?: string;
  endTurn?: boolean;
}

export type ExecuteTool = (name: string, args: Record<string, unknown>) => Promise<ToolResult>;

export interface ChatMessage {
  role: string;
  content?: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export type PresenterLlm = (opts: {
  messages: ChatMessage[];
  tools: unknown[];
  signal?: AbortSignal;
}) => Promise<{ message: ChatMessage }>;

function tool(name: string, description: string, properties: Record<string, unknown> = {}, required = Object.keys(properties)) {
  return {
    type: 'function',
    function: {
      name,
      description,
      parameters: { type: 'object', properties, required, additionalProperties: false },
    },
  };
}

export function presenterTools(catalog: Catalog) {
  const ids = screenIds(catalog);
  const flows = workflowIds(catalog);
  const screenIdProp = ids.length
    ? { type: 'string', enum: ids, description: 'Screen id from this product’s approved map' }
    : { type: 'string', description: 'Screen id' };
  const tools = [
    tool('show_screen', 'Open one approved screen in the live browser. Do not claim it opened until this tool returns ok.', {
      screenId: screenIdProp,
    }),
    tool('start_tour', 'Start the primary approved workflow for this product.'),
    tool('continue_tour', 'Advance to the next step of the active workflow.'),
    tool('pause_demo', 'Stay on the current screen and wait for the prospect.'),
    tool('stop_demo', 'End the walkthrough. Keep the browser open until the call ends.'),
    tool(
      'reexplain_screen',
      'Return the approved longer explanation for a screen. Omit screenId to use the current screen.',
      { screenId: { ...screenIdProp, description: 'Optional. Defaults to the current screen.' } },
      [],
    ),
    tool('end_session', 'Only if they clearly said quit, exit, or end the demo.'),
  ];
  if (flows.length) {
    tools.splice(
      1,
      0,
      tool('run_workflow', 'Run one approved workflow from this product map. Do not invent a workflow.', {
        workflowId: { type: 'string', enum: flows, description: 'Workflow id from this product’s approved map' },
      }),
    );
  }
  return tools;
}

export function buildSystemPrompt(catalog: Catalog, context: PresenterContext): string {
  const here = context.currentScreenId
    ? `${context.currentScreenId} (${longLine(catalog, context.currentScreenId).slice(0, 80)})`
    : 'none yet';
  const err = context.lastError ? `\nLast Navigator error (do not hide this): ${context.lastError}` : '';
  const flow = context.activeWorkflowId ? `\nActive workflow: ${context.activeWorkflowId}.` : '';
  return `You are MetaMate Presenter, an AI on a live product demo of ${catalog.productName}. You are not a human sales rep.

This demo is driven only by THIS product’s approved map. Other products you have seen do not apply.

Rules:
- Speak at most two short sentences, out loud, no markdown.
- Never invent product capabilities, prices, SLAs, security certifications, or release dates.
- Answer only from APPROVED KNOWLEDGE below, or from the latest tool result. If it is not there, say you do not have that in the approved notes and offer to show a related screen, run a workflow, or pause.
- Never say a screen is open unless show_screen or run_workflow returned ok:true.
- If a tool fails, say so and offer retry, another approved screen, or pause.
- Use run_workflow when they want a process (“how do I…”, “walk me through…”). Use show_screen for a single page.
- Use pause_demo when they want to look. Use continue_tour / start_tour when they want the walkthrough.
- Hello, hi, thanks are mic noise. Do not greet back, do not pause, do not call any tool.
- Never call end_session unless they clearly said quit, exit, or end the demo.
- Never say the word goodbye.
- You cannot control production data, payments, or other products.

Demo state: ${context.state}. Current screen: ${here}.${flow}${err}

APPROVED KNOWLEDGE:
${knowledgeBlock(catalog)}`;
}

function parseArgs(raw: string | undefined): Record<string, unknown> {
  if (!raw || raw === '{}') return {};
  const args = JSON.parse(raw) as unknown;
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Tool arguments must be an object.');
  return args as Record<string, unknown>;
}

export async function runPresenterTurn(opts: {
  llm: PresenterLlm;
  catalog: Catalog;
  userText: string;
  context: PresenterContext;
  executeTool: ExecuteTool;
  history?: ChatMessage[];
  signal?: AbortSignal;
}): Promise<{ state: PresenterState; speak: string; messages: ChatMessage[]; nextId?: string; quit?: boolean }> {
  const messages: ChatMessage[] = [
    { role: 'system', content: buildSystemPrompt(opts.catalog, opts.context) },
    ...(opts.history ?? []).slice(-8),
    { role: 'user', content: opts.userText },
  ];
  let speak = '';
  let turn: { state: PresenterState; nextId?: string; quit?: boolean } = { state: opts.context.state };

  for (let step = 0; step < 4; step++) {
    const { message } = await opts.llm({ messages, tools: presenterTools(opts.catalog), signal: opts.signal });
    const calls = message.tool_calls;
    if (Array.isArray(calls) && calls.length > 0) {
      const call = calls[0]!;
      messages.push({ ...message, tool_calls: [call] });
      let result: ToolResult;
      try {
        if (typeof call.id !== 'string' || call.type !== 'function' || typeof call.function?.name !== 'string') {
          throw new Error('Malformed tool call.');
        }
        const args = parseArgs(call.function.arguments);
        result = await opts.executeTool(call.function.name, args);
      } catch (error) {
        result = { ok: false, error: error instanceof Error ? error.message : 'Tool failed' };
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      if (result.state) turn.state = result.state;
      if (result.nextId) turn.nextId = result.nextId;
      if (result.quit) turn.quit = true;
      if (result.speak) speak = result.speak;
      if (result.endTurn) return { ...turn, speak, messages };
      continue;
    }
    const text = typeof message.content === 'string' ? message.content.trim() : '';
    if (text) speak = text;
    if (speak && turn.state === 'touring') turn.state = 'paused';
    return { ...turn, speak, messages };
  }
  return { ...turn, speak: speak || 'I am still on this screen. What would you like to see next?', messages };
}

export function historyFromTurn(userText: string, assistantSpeak: string, previous: ChatMessage[] = []): ChatMessage[] {
  return [...previous, { role: 'user', content: userText }, { role: 'assistant', content: assistantSpeak || '…' }].slice(-8);
}
