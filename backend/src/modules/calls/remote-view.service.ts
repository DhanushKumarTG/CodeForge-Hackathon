import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import type { Browser, BrowserContext, Page } from 'puppeteer-core';
import { decryptSecret } from '../../common/crypto';
import { AppConfig } from '../../config/app-config.service';
import { BrowserLearner } from '../products/browser-learner.service';

interface Session {
  context: BrowserContext;
  page: Page;
  path: string;
  shot: { at: number; screen: string; buf: Buffer } | null;
  last: number;
}

interface ProductRow {
  id?: string;
  product_url: string;
  demo_username: string | null;
  demo_secret_enc: string | null;
  allowed_domains: string[] | null;
}

/**
 * Shows a product that needs a login inside the call window. A real browser on the server signs in with
 * the saved demo login once per call, goes where the demo goes, and hands the window pictures of what
 * it sees. The prospect never receives the login and cannot click, so the product cannot be changed.
 */
@Injectable()
export class RemoteView implements OnModuleDestroy {
  private readonly log = new Logger('RemoteView');
  private browser: Promise<Browser> | null = null;
  private readonly sessions = new Map<string, Session>();
  private readonly timer: NodeJS.Timeout;

  constructor(
    private readonly cfg: AppConfig,
    private readonly learner: BrowserLearner,
  ) {
    this.timer = setInterval(() => void this.sweep(), 20_000);
    this.timer.unref();
  }

  /** True when this product has a demo login worth signing in with and a browser to do it. */
  canShow(row: Record<string, unknown>): boolean {
    const c = row as unknown as ProductRow;
    return this.cfg.get('REMOTE_VIEW') && this.learner.available() && !!c.demo_username && !!c.demo_secret_enc;
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    for (const id of [...this.sessions.keys()]) await this.close(id);
    if (this.browser) await (await this.browser).close().catch(() => undefined);
  }

  async close(callId: string): Promise<void> {
    const s = this.sessions.get(callId);
    if (!s) return;
    this.sessions.delete(callId);
    await s.context.close().catch(() => undefined);
    this.log.log(`${callId.slice(0, 8)} window closed`);
  }

  private async sweep(): Promise<void> {
    const idle = this.cfg.get('REMOTE_VIEW_IDLE_SECONDS') * 1000;
    for (const [id, s] of this.sessions) if (Date.now() - s.last > idle) await this.close(id);
    if (!this.sessions.size && this.browser) {
      const b = await this.browser;
      this.browser = null;
      await b.close().catch(() => undefined);
      this.log.log('Browser stopped (no open windows)');
    }
  }

  private launch(): Promise<Browser> {
    this.browser ??= import('puppeteer-core').then((p) => p.launch({ executablePath: this.learner.executable()!, headless: true, args: ['--no-first-run', '--disable-gpu'] }));
    return this.browser;
  }

  private async open(callId: string, c: ProductRow): Promise<Session> {
    const t0 = Date.now();
    if (this.sessions.size >= this.cfg.get('REMOTE_VIEW_MAX')) {
      // A watched window asks for a new picture every second or two. One quiet for 15 seconds has no viewer,
      // so it makes way for the new call instead of turning it away.
      const quiet = [...this.sessions.entries()].filter(([, s]) => Date.now() - s.last > 15_000).sort((a, b) => a[1].last - b[1].last)[0];
      if (!quiet) throw new ServiceUnavailableException('Too many product windows are open');
      this.log.log(`${quiet[0].slice(0, 8)} window closed to make room (no viewer for ${Math.round((Date.now() - quiet[1].last) / 1000)}s)`);
      await this.close(quiet[0]);
    }
    const browser = await this.launch();
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.setUserAgent('MetaMateDemo/1.0');
    await page.evaluateOnNewDocument('window.__name = (f) => f;');
    const start = new URL(c.product_url);
    const allowed = new Set([start.hostname, ...(c.allowed_domains ?? [])]);
    let signedIn = false;
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      try {
        const type = req.resourceType();
        if ((type === 'document' || type === 'xhr' || type === 'fetch') && !allowed.has(new URL(req.url()).hostname) && !req.url().startsWith('data:')) return void req.abort();
        // The demo is view-only. Writes are allowed only while signing in.
        if (signedIn && !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) return void req.abort();
      } catch {
        /* fall through */
      }
      void req.continue();
    });
    const timeout = this.cfg.get('CRAWLER_NAV_TIMEOUT_MS');
    await this.learner.open(page, start.toString(), timeout);
    const password = decryptSecret(c.demo_secret_enc!, this.cfg.get('SECRETS_KEY'));
    // A slow single-page app can still be drawing when the first attempt looks for its sign-in box, so try up to three times.
    let r = await this.learner.signIn(page, start, c.demo_username!, password, timeout);
    for (let i = 0; i < 2 && !r.ok; i++) {
      this.log.warn(`${callId.slice(0, 8)} sign-in attempt ${i + 1} failed: ${r.detail}`);
      await this.learner.open(page, start.toString(), timeout);
      r = await this.learner.signIn(page, start, c.demo_username!, password, timeout);
    }
    if (!r.ok && !r.detail.startsWith('No login form')) {
      await context.close().catch(() => undefined);
      throw new ServiceUnavailableException(`The product window could not sign in: ${r.detail}`);
    }
    signedIn = true;
    this.log.log(`${callId.slice(0, 8)} window opened for ${start.origin} in ${Date.now() - t0}ms: ${r.ok ? 'signed in' : r.detail}`);
    const s: Session = { context, page, path: '', shot: null, last: Date.now() };
    this.sessions.set(callId, s);
    return s;
  }

  /** Opens and signs in the window ahead of the first picture, so the prospect does not wait for it. */
  warm(callId: string, row: Record<string, unknown>): void {
    if (this.sessions.has(callId) || this.queue.has(callId)) return;
    const c = row as unknown as ProductRow;
    const job = (this.queue.get(callId) ?? Promise.resolve()).catch(() => undefined).then(async () => {
      if (!this.sessions.has(callId)) await this.open(callId, c);
    });
    this.queue.set(callId, job);
    void job
      .catch((e: Error) => this.log.warn(`${callId.slice(0, 8)} could not warm the window: ${e.message}`))
      .finally(() => {
        if (this.queue.get(callId) === job) this.queue.delete(callId);
      });
  }

  /** A picture of the product at `screen` (a path such as /app/users). */
  async frame(callId: string, row: Record<string, unknown>, screen: string): Promise<Buffer> {
    const c = row as unknown as ProductRow;
    const run = async (): Promise<Buffer> => {
      const s = this.sessions.get(callId) ?? (await this.open(callId, c));
      s.last = Date.now();
      if (s.shot && s.shot.screen === screen && Date.now() - s.shot.at < 1500) return s.shot.buf;
      if (s.path !== screen) {
        const target = new URL(screen, c.product_url).toString();
        await this.learner.open(s.page, target, this.cfg.get('CRAWLER_NAV_TIMEOUT_MS'));
        s.path = screen;
      }
      const buf = Buffer.from(await s.page.screenshot({ type: 'jpeg', quality: 72 }));
      s.shot = { at: Date.now(), screen, buf };
      return buf;
    };
    // One capture at a time per call, so polling never piles up. The window is created inside the first queued job.
    // A window can fail while it warms up (the browser is still starting, the page is slow). Close it and try once more.
    const attempt = async (): Promise<Buffer> => {
      try {
        return await run();
      } catch (e) {
        this.log.warn(`${callId.slice(0, 8)} could not capture ${screen}: ${(e as Error).message}. Retrying once.`);
        await this.close(callId);
        return run();
      }
    };
    const job = (this.queue.get(callId) ?? Promise.resolve()).catch(() => undefined).then(attempt);
    this.queue.set(callId, job);
    try {
      return await job;
    } finally {
      if (this.queue.get(callId) === job) this.queue.delete(callId);
    }
  }

  private readonly queue = new Map<string, Promise<unknown>>();
}
