/**
 * A small client for OpenRouter's chat API (https://openrouter.ai/docs). OpenRouter speaks the
 * OpenAI chat format for every model it hosts, so one thin client covers all of them and the
 * model is just a setting. No SDK is needed.
 */

export interface OrToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface OrMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OrToolCall[];
  tool_call_id?: string;
}

export interface OrRequest {
  model: string;
  /** Tried in order by OpenRouter if `model` is down or rate limited. */
  models?: string[];
  messages: OrMessage[];
  tools?: unknown[];
  /** Left out when there is no cap. */
  max_tokens?: number;
  temperature?: number;
  response_format?: { type: 'json_object' };
  /** Models that think before answering (Gemini, o-series) spend max_tokens on it, so keep the effort low for chat. */
  reasoning?: { effort: 'minimal' | 'low' | 'medium' | 'high' };
  tool_choice?: 'auto' | 'required' | { type: 'function'; function: { name: string } };
}

export interface OrResponse {
  /** The model that actually answered, which can differ from the one requested when a fallback was used. */
  model?: string;
  choices: { message: OrMessage; finish_reason: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/** The one method the brain needs, so tests can swap in a fake. */
export interface ChatClient {
  chat(req: OrRequest): Promise<OrResponse>;
}

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'OpenRouterError';
  }
}

export interface OpenRouterOptions {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  /** Shown on OpenRouter's rankings and your activity page. Optional. */
  referer?: string;
  title?: string;
}

export class OpenRouterClient implements ChatClient {
  constructor(private readonly opt: OpenRouterOptions) {}

  async chat(req: OrRequest): Promise<OrResponse> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.opt.timeoutMs);
    try {
      const res = await fetch(`${this.opt.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${this.opt.apiKey}`,
          'Content-Type': 'application/json',
          ...(this.opt.referer ? { 'HTTP-Referer': this.opt.referer } : {}),
          ...(this.opt.title ? { 'X-Title': this.opt.title } : {}),
        },
        body: JSON.stringify(req),
      });
      const body = (await res.json().catch(() => null)) as (OrResponse & { error?: { message?: string; code?: number } }) | null;
      // OpenRouter can answer 200 with an error inside the body, so check both.
      if (!res.ok || body?.error) {
        const msg = String(body?.error?.message ?? res.statusText ?? 'Request failed').slice(0, 200);
        throw new OpenRouterError(msg, res.ok ? (body?.error?.code ?? null) : res.status);
      }
      if (!body) throw new OpenRouterError('OpenRouter returned an unreadable response', res.status);
      return body;
    } catch (e) {
      if (e instanceof OpenRouterError) throw e;
      if (e instanceof Error && e.name === 'AbortError') throw new OpenRouterError(`OpenRouter did not answer within ${this.opt.timeoutMs}ms`, null);
      throw new OpenRouterError(`Could not reach OpenRouter (${e instanceof Error ? e.message : 'network error'})`, null);
    } finally {
      clearTimeout(timer);
    }
  }
}
