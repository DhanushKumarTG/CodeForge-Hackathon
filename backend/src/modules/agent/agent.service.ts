import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.service';
import { AgentBrain, BrainInput, BrainOutput, RuleBasedBrain } from './agent-brain';
import { LlmBrain } from './llm-brain';
import { ChatClient, OpenRouterClient, OpenRouterError } from './openrouter.client';

export interface AgentStatus {
  mode: 'llm' | 'rules';
  /** Plain-words reason when the rule-based brain is in use. */
  reason: string | null;
  model: string | null;
}

/** A key that is empty or still a placeholder never reaches the network. */
export function keyProblem(key: string): string | null {
  const k = key.trim();
  if (!k) return 'No OPENROUTER_API_KEY is set';
  if (/dummy|replace|placeholder|changeme/i.test(k) || !k.startsWith('sk-or-')) return 'OPENROUTER_API_KEY is still a placeholder';
  return null;
}

const BREAKER_FAILURES = 3;
const BREAKER_PAUSE_MS = 60_000;

/**
 * Chooses who answers. The OpenRouter agent when it is configured and healthy, the rule-based
 * agent otherwise. A demo call never fails because the model is unavailable: every model error
 * falls back, and after repeated failures the model is skipped for a minute so people do not wait
 * on timeouts.
 */
@Injectable()
export class AgentService implements AgentBrain {
  private readonly logger = new Logger('Agent');
  private readonly rules = new RuleBasedBrain();
  private readonly llm: LlmBrain | null;
  private readonly client: ChatClient | null = null;
  private readonly offReason: string | null;
  private readonly model: string;
  private failures = 0;
  private pausedUntil = 0;

  constructor(cfg: AppConfig) {
    this.model = cfg.get('AGENT_MODEL');
    const problem = cfg.get('AGENT_BRAIN') === 'rules' ? 'AGENT_BRAIN is set to rules' : keyProblem(cfg.get('OPENROUTER_API_KEY'));
    this.offReason = problem;
    if (problem) {
      this.llm = null;
      this.logger.warn(`Using the rule-based agent: ${problem}.`);
      return;
    }
    this.client = new OpenRouterClient({
      apiKey: cfg.get('OPENROUTER_API_KEY'),
      baseUrl: cfg.get('OPENROUTER_BASE_URL'),
      timeoutMs: cfg.get('AGENT_TIMEOUT_MS'),
      referer: cfg.get('PUBLIC_APP_URL'),
      title: cfg.get('APP_NAME'),
    });
    const debug = cfg.get('AGENT_DEBUG') ? (line: string) => this.logger.log(`[debug] ${line}`) : undefined;
    const fallbackModels = cfg.get('AGENT_FALLBACK_MODELS').split(',').map((m) => m.trim()).filter(Boolean);
    this.llm = new LlmBrain(this.client, { model: this.model, fallbackModels, maxTokens: cfg.get('AGENT_MAX_TOKENS'), maxRounds: cfg.get('AGENT_MAX_ROUNDS'), temperature: cfg.get('AGENT_TEMPERATURE'), reasoningEffort: cfg.get('AGENT_REASONING_EFFORT'), ...(debug ? { debug } : {}) });
    this.logger.log(`OpenRouter agent ready (model ${this.model}${fallbackModels.length ? `, fallbacks ${fallbackModels.join(', ')}` : ''}).`);
  }

  /** The raw model connection, for jobs other than the live demo (such as learning a product). Null when no real key is set. */
  llmHandle(): { client: ChatClient; name: string } | null {
    return this.client ? { client: this.client, name: this.model } : null;
  }

  status(): AgentStatus {
    const paused = Date.now() < this.pausedUntil;
    return {
      mode: this.llm && !paused ? 'llm' : 'rules',
      reason: this.offReason ?? (paused ? 'The model failed repeatedly, retrying shortly' : null),
      model: this.llm ? this.model : null,
    };
  }

  async respond(input: BrainInput): Promise<BrainOutput> {
    const started = Date.now();
    const fallback = (reason: string): BrainOutput => ({
      ...this.rules.respond(input),
      trace: { brain: 'rules', latencyMs: Date.now() - started, fallbackReason: reason },
    });

    if (!this.llm) return fallback(this.offReason ?? 'The model is off');
    if (Date.now() < this.pausedUntil) return fallback('The model is paused after repeated failures');
    try {
      const out = await this.llm.respond(input);
      this.failures = 0;
      const t = out.trace;
      this.logger.log(`llm ${t?.model} ${t?.latencyMs}ms in=${t?.inputTokens} out=${t?.outputTokens} tools=${t?.toolCalls?.map((x) => x.name).join(',') || '-'}`);
      return out;
    } catch (e) {
      this.failures++;
      if (this.failures >= BREAKER_FAILURES) {
        this.pausedUntil = Date.now() + BREAKER_PAUSE_MS;
        this.failures = 0;
        this.logger.error(`The model failed ${BREAKER_FAILURES} times in a row. Using the rule-based agent for ${BREAKER_PAUSE_MS / 1000}s.`);
      }
      // Log the class and status only. The key is never part of an error message.
      const reason = e instanceof OpenRouterError ? `OpenRouter ${e.status ?? 'error'}: ${e.message}` : e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : 'Unknown error';
      this.logger.warn(`Model failed, answering with rules. ${reason}`);
      return fallback(reason);
    }
  }
}
