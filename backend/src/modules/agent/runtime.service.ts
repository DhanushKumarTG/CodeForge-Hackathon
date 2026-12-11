import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { ProductMap } from '../../database/entities';
import { AppConfig } from '../../config/app-config.service';
import { BrainInput, BrainOutput, RuleBasedBrain } from './agent-brain';
import { BrowserSession, playwrightAvailable } from './browser.session';
import {
  Catalog,
  CatalogRoute,
  catalogFromProduct,
  emptyMapLine,
  getScreen,
  getWorkflow,
  longLine,
  nextWorkflowStep,
  pausedLine,
  primaryWorkflow,
  resolveScreenPath,
  shortLine,
  tourEndCancel,
  tourStartLine,
} from './catalog';
import { createPresenterLlm, presenterConfigured } from './llm';
import { ChatMessage, ExecuteTool, PresenterLlm, PresenterState, historyFromTurn, runPresenterTurn } from './presenter';
import { SpeechService } from './speech.service';
import { classifyUtterance, isUsableTranscript, sanitizePresenterSpeech, shouldAbortNavigator } from './utterance';

/** Splits a reply into a short first clip and a few larger ones, so speech starts quickly. */
export function splitForSpeech(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g)?.map((x) => x.trim()).filter(Boolean) ?? [text];
  if (sentences.length <= 1) return [text];
  const parts = [sentences[0]];
  let cur = '';
  for (const x of sentences.slice(1)) {
    if (cur && (cur + ' ' + x).length > 260) {
      parts.push(cur);
      cur = x;
    } else cur = cur ? `${cur} ${x}` : x;
  }
  if (cur) parts.push(cur);
  return parts;
}

export interface AgentSnapshot {
  status: PresenterState | 'starting' | 'live' | 'ended';
  speaking: boolean;
  paused: boolean;
  navigatorReady: boolean;
  hasFrame: boolean;
  frameAt: number | null;
  ttsId: string | null;
  /** Clips of the current reply in speaking order; the first is ready within a sentence's synthesis time. */
  ttsIds: string[];
  lastSpoken: string | null;
  lastError: string | null;
  presenter: 'llm' | 'rules';
  stt: boolean;
  tts: boolean;
}

export interface AttachOpts {
  callId: string;
  productName: string;
  productUrl: string | null;
  productMap: ProductMap | null;
  routes?: CatalogRoute[];
  demoUsername?: string | null;
  demoPassword?: string | null;
}

interface LiveRuntime {
  callId: string;
  catalog: Catalog;
  productUrl: string | null;
  demoUsername?: string | null;
  demoPassword?: string | null;
  state: PresenterState;
  speaking: boolean;
  navigatorReady: boolean;
  currentScreenId: string | null;
  activeWorkflowId: string | null;
  lastError: string | null;
  frame?: { mime: string; buf: Buffer; at: number };
  tts: Map<string, { mime: string; buf: Buffer }>;
  lastTtsId: string | null;
  lastTtsIds: string[];
  lastSpoken: string;
  history: ChatMessage[];
  browser?: BrowserSession;
  speakAbort?: AbortController;
  attach: Promise<void>;
}

const idleSnapshot = (cfg: { presenter: 'llm' | 'rules'; stt: boolean; tts: boolean }): AgentSnapshot => ({
  status: 'idle',
  speaking: false,
  paused: false,
  navigatorReady: false,
  hasFrame: false,
  frameAt: null,
  ttsId: null,
  ttsIds: [],
  lastSpoken: null,
  lastError: null,
  presenter: cfg.presenter,
  stt: cfg.stt,
  tts: cfg.tts,
});

function isSampleHost(url: string | null): boolean {
  if (!url) return true;
  try {
    return /\.(example|test|invalid)$/i.test(new URL(url).hostname);
  } catch {
    return true;
  }
}

@Injectable()
export class AgentRuntimeService implements OnModuleDestroy {
  private readonly logger = new Logger(AgentRuntimeService.name);
  private readonly sessions = new Map<string, LiveRuntime>();
  private readonly rules = new RuleBasedBrain();

  constructor(
    private readonly cfg: AppConfig,
    private readonly speech: SpeechService,
  ) {}

  private flags() {
    return {
      presenter: presenterConfigured({
        OPENROUTER_API_KEY: this.cfg.get('OPENROUTER_API_KEY'),
        OPENROUTER_MODEL: this.cfg.get('AGENT_MODEL'),
      })
        ? ('llm' as const)
        : ('rules' as const),
      stt: this.speech.sttReady,
      tts: this.speech.ttsReady,
    };
  }

  snapshot(callId: string): AgentSnapshot {
    const flags = this.flags();
    const s = this.sessions.get(callId);
    if (!s) return idleSnapshot(flags);
    return {
      status: s.state === 'paused' ? 'paused' : s.state === 'stopped' ? 'stopped' : s.navigatorReady || s.state !== 'idle' ? 'live' : 'starting',
      speaking: s.speaking,
      paused: s.state === 'paused',
      navigatorReady: s.navigatorReady,
      hasFrame: Boolean(s.frame),
      frameAt: s.frame?.at ?? null,
      ttsId: s.lastTtsId,
      ttsIds: s.lastTtsIds,
      lastSpoken: s.lastSpoken || null,
      lastError: s.lastError,
      presenter: flags.presenter,
      stt: flags.stt,
      tts: flags.tts,
    };
  }

  frame(callId: string): { mime: string; buf: Buffer } | null {
    const frame = this.sessions.get(callId)?.frame;
    return frame ? { mime: frame.mime, buf: frame.buf } : null;
  }

  ttsAudio(callId: string, id: string): { mime: string; buf: Buffer } | null {
    const s = this.sessions.get(callId);
    if (!s) return null;
    if (id === 'latest') return s.lastTtsId ? (s.tts.get(s.lastTtsId) ?? null) : null;
    return s.tts.get(id) ?? null;
  }

  attach(opts: AttachOpts): Promise<void> {
    const existing = this.sessions.get(opts.callId);
    if (existing) return existing.attach;
    const catalog = catalogFromProduct({
      name: opts.productName,
      url: opts.productUrl,
      map: opts.productMap,
      routes: opts.routes,
    });
    const session: LiveRuntime = {
      callId: opts.callId,
      catalog,
      productUrl: opts.productUrl,
      demoUsername: opts.demoUsername,
      demoPassword: opts.demoPassword,
      state: 'idle',
      speaking: false,
      navigatorReady: false,
      currentScreenId: catalog.screens[0]?.id ?? null,
      activeWorkflowId: primaryWorkflow(catalog)?.id ?? null,
      lastError: null,
      tts: new Map(),
      lastTtsId: null,
      lastTtsIds: [],
      lastSpoken: '',
      history: [],
      attach: Promise.resolve(),
    };
    session.attach = this.boot(session);
    this.sessions.set(opts.callId, session);
    return session.attach;
  }

  async close(callId: string): Promise<void> {
    const s = this.sessions.get(callId);
    if (!s) return;
    s.speakAbort?.abort();
    s.browser?.abort();
    await s.browser?.close();
    this.sessions.delete(callId);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.sessions.keys()].map((id) => this.close(id)));
  }

  async transcribe(callId: string, buf: Buffer, mime: string): Promise<string | null> {
    const text = await this.speech.transcribe(buf, mime);
    const last = this.sessions.get(callId)?.lastSpoken;
    if (!isUsableTranscript(text, last)) return null;
    return text;
  }

  async announce(callId: string, text: string): Promise<void> {
    const s = await this.require(callId);
    await this.speak(s, text);
  }

  /** Moves the visible mouse to the control named `label` on the page that is showing, then refreshes the picture. */
  async point(callId: string, label: string): Promise<void> {
    const s = this.sessions.get(callId);
    if (!s?.browser?.ready) return;
    await s.browser.pointAt(label, () => this.capture(s));
    await this.capture(s);
  }

  async show(callId: string, screenId: string): Promise<void> {
    const s = await this.require(callId);
    await this.visit(s, screenId);
  }

  async command(callId: string, kind: 'pause' | 'stop' | 'resume' | 'quit'): Promise<BrainOutput> {
    const s = await this.require(callId);
    s.speakAbort?.abort();
    s.speaking = false;
    if (kind === 'pause' || kind === 'stop' || kind === 'quit') {
      s.browser?.abort();
      s.state = kind === 'pause' ? 'paused' : 'stopped';
      const line = kind === 'pause' ? pausedLine : tourEndCancel;
      await this.speak(s, line);
      return { intent: kind, replies: [line], events: [] };
    }
    s.state = 'paused';
    const line = 'Resuming from this screen. What would you like to see?';
    await this.speak(s, line);
    return { intent: 'resume', replies: [line], events: [] };
  }

  async respond(callId: string, input: BrainInput): Promise<BrainOutput> {
    const s = await this.require(callId);
    const classified = classifyUtterance(input.text, s.catalog, { speaking: s.speaking });
    if (classified.kind === 'ignore') {
      return { intent: classified.reason ?? 'ignore', replies: [], events: [] };
    }
    if (classified.kind === 'pause' || classified.kind === 'stop' || classified.kind === 'resume' || classified.kind === 'quit') {
      return this.command(callId, classified.kind);
    }
    if (shouldAbortNavigator(classified.kind)) s.browser?.abort();
    s.speakAbort?.abort();

    if (classified.kind === 'goto' && classified.screenId) {
      return this.showScreen(s, classified.screenId, input.text, false);
    }
    if (classified.kind === 'workflow' && classified.workflowId) {
      return this.runWorkflow(s, classified.workflowId, input.text);
    }
    if (classified.kind === 'reexplain') {
      const id = classified.screenId ?? s.currentScreenId;
      const line = longLine(s.catalog, id) || 'I am on this screen. What would you like me to cover?';
      await this.speak(s, line);
      return { intent: 'reexplain', replies: [line], events: [] };
    }
    if (classified.kind === 'start') {
      if (!s.catalog.screens.length) {
        await this.speak(s, emptyMapLine);
        return { intent: 'start', replies: [emptyMapLine], events: [] };
      }
      const flow = primaryWorkflow(s.catalog);
      if (flow) return this.runWorkflow(s, flow.id, input.text);
      const first = s.catalog.screens[0]?.id;
      await this.speak(s, tourStartLine);
      if (first) return this.showScreen(s, first, input.text, true);
      return { intent: 'start', replies: [tourStartLine], events: [] };
    }

    if (this.flags().presenter === 'llm') {
      try {
        return await this.llmTurn(s, input);
      } catch (error) {
        this.logger.warn(`Presenter LLM failed, using rules: ${error instanceof Error ? error.message : error}`);
      }
    }
    return this.rulesTurn(s, input);
  }

  private async boot(s: LiveRuntime): Promise<void> {
    if (!this.cfg.get('AGENT_NAVIGATOR_ENABLED') || !s.productUrl || isSampleHost(s.productUrl)) return;
    if (!(await playwrightAvailable())) {
      this.logger.warn('Playwright is not available; demo will use the product iframe / sample screens.');
      return;
    }
    const browser = new BrowserSession();
    try {
      await browser.open({
        url: s.productUrl,
        username: s.demoUsername,
        password: s.demoPassword,
        headless: this.cfg.get('AGENT_HEADLESS'),
        channel: this.cfg.get('AGENT_BROWSER_CHANNEL') || undefined,
      });
      s.browser = browser;
      s.navigatorReady = true;
      await this.capture(s);
    } catch (error) {
      s.lastError = error instanceof Error ? error.message : 'Could not open the product browser';
      this.logger.warn(`Navigator boot failed: ${s.lastError}`);
      await browser.close();
    }
  }

  private async require(callId: string): Promise<LiveRuntime> {
    const s = this.sessions.get(callId);
    if (!s) {
      throw new Error(`No agent runtime for call ${callId}`);
    }
    await s.attach.catch((error) => {
      this.logger.warn(`Navigator attach: ${error instanceof Error ? error.message : error}`);
    });
    return s;
  }

  private llm(): PresenterLlm {
    return createPresenterLlm({
      apiKey: this.cfg.get('OPENROUTER_API_KEY'),
      model: this.cfg.get('AGENT_MODEL'),
    });
  }

  private async llmTurn(s: LiveRuntime, input: BrainInput): Promise<BrainOutput> {
    const executeTool: ExecuteTool = async (name, args) => this.executeTool(s, name, args);
    const result = await runPresenterTurn({
      llm: this.llm(),
      catalog: s.catalog,
      userText: input.text,
      context: {
        state: s.state,
        currentScreenId: s.currentScreenId,
        activeWorkflowId: s.activeWorkflowId,
        lastError: s.lastError,
        productName: s.catalog.productName,
      },
      executeTool,
      history: s.history,
    });
    s.state = result.state;
    if (result.nextId) s.currentScreenId = result.nextId;
    const speak = sanitizePresenterSpeech(result.speak, input.text);
    s.history = historyFromTurn(input.text, speak, s.history);
    if (speak) await this.speak(s, speak);
    const screen = getScreen(s.catalog, s.currentScreenId);
    const events: BrainOutput['events'] = [];
    if (result.nextId && screen) {
      events.push({ type: 'action', screen: screen.path || screen.id, body: `Opens ${screen.id}` });
    }
    return {
      intent: result.quit ? 'goodbye' : 'presenter',
      replies: speak ? [speak] : [],
      events,
    };
  }

  private async rulesTurn(s: LiveRuntime, input: BrainInput): Promise<BrainOutput> {
    const out = this.rules.respond({ ...input, currentScreen: s.currentScreenId ?? input.currentScreen });
    for (const ev of out.events) {
      if (ev.type === 'action' && ev.screen) {
        await this.visit(s, ev.screen);
      }
    }
    const replies = out.replies.filter(Boolean);
    if (replies[0]) await this.speak(s, replies.join(' '));
    return out;
  }

  private async executeTool(s: LiveRuntime, name: string, args: Record<string, unknown>) {
    if (name === 'show_screen') {
      const screenId = String(args.screenId ?? '');
      const shown = await this.visit(s, screenId);
      const screen = getScreen(s.catalog, screenId);
      s.state = 'paused';
      return {
        ok: shown.ok,
        state: 'paused' as const,
        nextId: screenId,
        speak: shown.ok ? shortLine(s.catalog, screenId) : undefined,
        error: shown.error,
        endTurn: true,
        path: screen?.path,
      };
    }
    if (name === 'run_workflow') {
      const wf = getWorkflow(s.catalog, String(args.workflowId ?? ''));
      if (!wf) return { ok: false, error: 'That workflow is not in this product map.' };
      const first = wf.steps[0];
      s.activeWorkflowId = wf.id;
      s.state = 'touring';
      if (first) await this.visit(s, first);
      return { ok: true, state: 'touring' as const, nextId: first, speak: `${wf.name}. ${shortLine(s.catalog, first)}`, endTurn: true };
    }
    if (name === 'start_tour') {
      const flow = primaryWorkflow(s.catalog);
      if (flow) {
        s.activeWorkflowId = flow.id;
        const first = flow.steps[0];
        s.state = 'touring';
        if (first) await this.visit(s, first);
        return { ok: true, state: 'touring' as const, nextId: first, speak: tourStartLine, endTurn: true };
      }
      const first = s.catalog.screens[0]?.id;
      s.state = 'touring';
      if (first) await this.visit(s, first);
      return { ok: true, state: 'touring' as const, nextId: first, speak: s.catalog.screens.length ? tourStartLine : emptyMapLine, endTurn: true };
    }
    if (name === 'continue_tour') {
      const flow = getWorkflow(s.catalog, s.activeWorkflowId) ?? primaryWorkflow(s.catalog);
      const next = flow ? nextWorkflowStep(flow, s.currentScreenId) : null;
      if (!next) {
        s.state = 'paused';
        return { ok: true, state: 'paused' as const, speak: 'That is the last step in this walkthrough.', endTurn: true };
      }
      const shown = await this.visit(s, next);
      return { ok: shown.ok, state: 'touring' as const, nextId: next, speak: shortLine(s.catalog, next), endTurn: true, error: shown.error };
    }
    if (name === 'pause_demo') {
      s.browser?.abort();
      s.state = 'paused';
      return { ok: true, state: 'paused' as const, speak: pausedLine, endTurn: true };
    }
    if (name === 'stop_demo') {
      s.browser?.abort();
      s.state = 'stopped';
      return { ok: true, state: 'stopped' as const, speak: tourEndCancel, endTurn: true };
    }
    if (name === 'reexplain_screen') {
      const id = String(args.screenId ?? s.currentScreenId ?? '');
      return { ok: true, speak: longLine(s.catalog, id), endTurn: true };
    }
    if (name === 'end_session') {
      s.state = 'stopped';
      return { ok: true, quit: true, state: 'stopped' as const, speak: 'Ending the demo.', endTurn: true };
    }
    return { ok: false, error: `Unknown tool ${name}` };
  }

  private async showScreen(s: LiveRuntime, screenId: string, userText: string, touring: boolean): Promise<BrainOutput> {
    const shown = await this.visit(s, screenId);
    const screen = getScreen(s.catalog, screenId);
    const line = shown.ok
      ? shortLine(s.catalog, screenId)
      : `I could not open that screen. ${shown.error ?? 'Please try another one.'}`;
    s.state = touring ? 'touring' : 'paused';
    await this.speak(s, line);
    s.history = historyFromTurn(userText, line, s.history);
    return {
      intent: shown.ok ? 'feature' : 'unknown',
      replies: [line],
      events: shown.ok && screen ? [{ type: 'action', screen: screen.path || screen.id, body: `Opens ${screen.id}` }] : [],
    };
  }

  private async runWorkflow(s: LiveRuntime, workflowId: string, userText: string): Promise<BrainOutput> {
    const wf = getWorkflow(s.catalog, workflowId);
    if (!wf?.steps.length) {
      const line = 'I do not have an approved workflow for that in this product map.';
      await this.speak(s, line);
      return { intent: 'unknown', replies: [line], events: [] };
    }
    s.activeWorkflowId = wf.id;
    const first = wf.steps[0]!;
    return this.showScreen(s, first, userText, true);
  }

  private async visit(s: LiveRuntime, screenId: string): Promise<{ ok: boolean; error?: string }> {
    const screen = getScreen(s.catalog, screenId);
    const path = resolveScreenPath(s.catalog, screenId);
    s.currentScreenId = screen?.id ?? screenId;
    if (!s.browser?.ready) {
      s.lastError = null;
      return { ok: true };
    }
    const labels = [screen?.navLabel, ...(screen?.aliases ?? [])].filter((x): x is string => Boolean(x)).slice(0, 5);
    const result = await s.browser.visit(path, { labels });
    if (!result.ok) {
      s.lastError = result.error ?? 'Navigation failed';
      return { ok: false, error: s.lastError };
    }
    s.lastError = null;
    await this.capture(s);
    return { ok: true };
  }

  private async capture(s: LiveRuntime): Promise<void> {
    const buf = await s.browser?.screenshot();
    if (buf) s.frame = { mime: 'image/jpeg', buf, at: Date.now() };
  }

  private async speak(s: LiveRuntime, text: string): Promise<void> {
    const line = text.trim();
    if (!line) return;
    s.lastSpoken = line;
    s.speakAbort?.abort();
    const abort = new AbortController();
    s.speakAbort = abort;
    s.speaking = true;
    s.lastTtsIds = [];
    try {
      // Short clips synthesise in parallel and are published in order, so the first sentence plays
      // while the rest are still being generated instead of waiting for the whole answer.
      const parts = splitForSpeech(line);
      const jobs = parts.map((p) => this.speech.synthesize(p, abort.signal).catch(() => null));
      for (const job of jobs) {
        const audio = await job;
        if (abort.signal.aborted) break;
        if (!audio) continue;
        const id = randomUUID();
        s.tts.set(id, audio);
        s.lastTtsId = id;
        s.lastTtsIds = [...s.lastTtsIds, id];
        while (s.tts.size > 16) {
          const first = s.tts.keys().next().value;
          if (first) s.tts.delete(first);
          else break;
        }
      }
    } catch (error) {
      if (!abort.signal.aborted) this.logger.warn(`Speak failed: ${error instanceof Error ? error.message : error}`);
    } finally {
      if (s.speakAbort === abort) s.speaking = false;
    }
  }
}
