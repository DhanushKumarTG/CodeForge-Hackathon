import { Logger } from '@nestjs/common';

type PlaywrightModule = typeof import('playwright');
type Browser = import('playwright').Browser;
type Page = import('playwright').Page;

export interface BrowserOpenOpts {
  url: string;
  username?: string | null;
  password?: string | null;
  headless: boolean;
  channel?: string;
  slowMo?: number;
}

export interface VisitResult {
  ok: boolean;
  path: string;
  title: string;
  error?: string;
}

const CURSOR = `
(() => {
  if (document.getElementById('metamate-cursor')) return;
  const el = document.createElement('div');
  el.id = 'metamate-cursor';
  el.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" style="display:block"><path d="M3 2l7.5 19 2.7-8.1L21 10z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  el.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5));transition:left .05s linear,top .05s linear';
  document.documentElement.appendChild(el);
  window.addEventListener('mousemove', (e) => { el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; window.__mmx = e.clientX; window.__mmy = e.clientY; }, true);
})();
`;

export class BrowserSession {
  private readonly logger = new Logger(BrowserSession.name);
  private browser: Browser | null = null;
  private page: Page | null = null;
  private origin = '';
  private navAbort: AbortController | null = null;

  get ready(): boolean {
    return Boolean(this.page);
  }

  abort(): void {
    this.navAbort?.abort();
  }

  async open(opts: BrowserOpenOpts): Promise<void> {
    const pw = await loadPlaywright();
    if (!pw) throw new Error('Playwright is not installed. Run npm install in backend and npx playwright install chromium.');
    this.origin = new URL(opts.url).origin;
    this.browser = await pw.chromium.launch({
      headless: opts.headless,
      channel: opts.channel || undefined,
      slowMo: opts.slowMo ?? 80,
    });
    const context = await this.browser.newContext({
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: true,
    });
    this.page = await context.newPage();
    await this.page.addInitScript(CURSOR);
    await this.page.goto(opts.url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await this.page.waitForTimeout(600);
    if (opts.username && opts.password) {
      await this.tryLogin(opts.username, opts.password);
    }
  }

  async visit(pathOrUrl: string, opts?: { labels?: string[] }): Promise<VisitResult> {
    if (!this.page) return { ok: false, path: pathOrUrl, title: '', error: 'Browser is not open' };
    this.navAbort?.abort();
    this.navAbort = new AbortController();
    const signal = this.navAbort.signal;
    try {
      const target = this.resolve(pathOrUrl);
      await this.humanNavigate(target, opts?.labels);
      if (signal.aborted) return { ok: false, path: pathOrUrl, title: '', error: 'aborted' };
      await this.page.waitForLoadState('domcontentloaded', { timeout: 20_000 }).catch(() => undefined);
      await this.page.waitForTimeout(900);
      const url = this.page.url();
      const title = await this.page.title().catch(() => '');
      return { ok: true, path: new URL(url).pathname, title };
    } catch (error) {
      if (signal.aborted) return { ok: false, path: pathOrUrl, title: '', error: 'aborted' };
      const message = error instanceof Error ? error.message : 'Navigation failed';
      this.logger.warn(`Visit failed: ${message}`);
      return { ok: false, path: pathOrUrl, title: '', error: message };
    }
  }

  async screenshot(): Promise<Buffer | null> {
    if (!this.page) return null;
    try {
      return await this.page.screenshot({ type: 'jpeg', quality: 62, fullPage: false });
    } catch {
      return null;
    }
  }

  async html(): Promise<string | null> {
    if (!this.page) return null;
    try {
      return await this.page.content();
    } catch {
      return null;
    }
  }

  async close(): Promise<void> {
    this.abort();
    const browser = this.browser;
    this.browser = null;
    this.page = null;
    if (browser) await browser.close().catch(() => undefined);
  }

  private resolve(pathOrUrl: string): string {
    if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
    try {
      return new URL(pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`, this.origin).toString();
    } catch {
      return this.origin;
    }
  }

  private async humanNavigate(target: string, labels?: string[]): Promise<void> {
    if (!this.page) return;
    const current = this.page.url();
    if (samePath(current, target)) return;
    const byLabel = await this.findByLabel(labels);
    const link = byLabel ?? (await this.findLink(target));
    if (link) {
      const box = await link.boundingBox();
      if (box) await this.moveTo(box.x + box.width / 2, box.y + box.height / 2);
      await link.click({ timeout: 8_000 });
      return;
    }
    await this.page.goto(target, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  }

  private async findByLabel(labels?: string[]) {
    if (!this.page || !labels?.length) return null;
    for (const label of labels) {
      if (!label || label.length < 2) continue;
      const named = this.page.getByRole('link', { name: new RegExp(escapeRegExp(label), 'i') }).first();
      if (await named.count()) return named;
      const button = this.page.getByRole('button', { name: new RegExp(escapeRegExp(label), 'i') }).first();
      if (await button.count()) return button;
    }
    return null;
  }

  private async findLink(target: string) {
    if (!this.page) return null;
    const dest = new URL(target);
    const links = this.page.locator('a[href]');
    const n = Math.min(await links.count(), 80);
    for (let i = 0; i < n; i++) {
      const a = links.nth(i);
      const href = await a.getAttribute('href');
      if (!href) continue;
      try {
        const abs = new URL(href, this.page.url());
        if (abs.pathname.replace(/\/$/, '') === dest.pathname.replace(/\/$/, '')) return a;
      } catch {
        /* ignore */
      }
    }
    return null;
  }

  /**
   * Glides the visible mouse to the control with this text and rings it, the way a person points while explaining.
   * Nothing is clicked. Returns false when nothing on the page has that text.
   */
  async pointAt(label: string, onFrame?: () => Promise<void>): Promise<boolean> {
    if (!this.page) return false;
    const text = label.trim();
    if (text.length < 2) return false;
    const box = await this.page
      .evaluate((want: string) => {
        const norm = (x: string) => x.toLowerCase().replace(/\s+/g, ' ').trim();
        const w = norm(want);
        const visible = (e: Element) => {
          const r = e.getBoundingClientRect();
          const st = getComputedStyle(e);
          return r.width > 4 && r.height > 4 && st.visibility !== 'hidden' && st.display !== 'none';
        };
        const nodes = [...document.querySelectorAll('a,button,[role=button],[role=tab],[role=menuitem],[role=link],th,h1,h2,h3,h4,label,input,select,textarea,li,td,span,p')].filter(visible);
        const text = (e: Element) => norm((e as HTMLElement).innerText || (e as HTMLInputElement).placeholder || e.getAttribute('aria-label') || '');
        const best = nodes
          .map((e) => ({ e, t: text(e) }))
          .filter((x) => x.t && (x.t === w || x.t.includes(w) || w.includes(x.t)))
          .map((x) => ({ ...x, score: (x.t === w ? 0 : 1000) + x.t.length + (/^(A|BUTTON)$/.test(x.e.tagName) || x.e.getAttribute('role') ? -50 : 0) }))
          .sort((a, b) => a.score - b.score)[0]?.e;
        if (!best) return null;
        best.scrollIntoView({ block: 'center', inline: 'center' });
        const r = best.getBoundingClientRect();
        // A page that hydrates after load can wipe what was added before it; make sure the pointer exists.
        if (!document.getElementById('metamate-cursor')) {
          const el = document.createElement('div');
          el.id = 'metamate-cursor';
          el.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" style="display:block"><path d="M3 2l7.5 19 2.7-8.1L21 10z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
          el.style.cssText = 'position:fixed;left:80px;top:80px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5));transition:left .05s linear,top .05s linear';
          document.documentElement.appendChild(el);
          window.addEventListener('mousemove', (e) => { el.style.left = e.clientX + 'px'; el.style.top = e.clientY + 'px'; (window as any).__mmx = e.clientX; (window as any).__mmy = e.clientY; }, true);
        }
        let ring = document.getElementById('metamate-ring');
        if (!ring) {
          ring = document.createElement('div');
          ring.id = 'metamate-ring';
          document.documentElement.appendChild(ring);
        }
        ring.style.cssText = `position:fixed;z-index:2147483646;pointer-events:none;border-radius:10px;border:3px solid #7c5cff;box-shadow:0 0 0 6px rgba(124,92,255,.25);left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px`;
        // The ring is a hint for a few seconds, not a permanent mark on the page.
        setTimeout(() => ring?.remove(), 7000);
        return { x: r.left + Math.min(r.width / 2, 70), y: r.top + r.height / 2 };
      }, text)
      .catch(() => null);
    if (!box) return false;
    // A slow, curved glide so people can follow it, then a short rest on the target.
    const from = (await this.page.evaluate('({x: window.__mmx || 80, y: window.__mmy || 80})').catch(() => ({ x: 80, y: 80 }))) as { x: number; y: number };
    const steps = 28;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const bend = Math.sin(Math.PI * t) * 24;
      await this.page.mouse.move(from.x + (box.x - from.x) * ease, from.y + (box.y - from.y) * ease - bend);
      await this.page.waitForTimeout(16);
      // Pictures along the way, so the viewer sees the pointer travel and not just arrive.
      if (onFrame && i % 9 === 0) await onFrame();
    }
    await this.page.evaluate(`window.__mmx = ${Math.round(box.x)}; window.__mmy = ${Math.round(box.y)};`).catch(() => undefined);
    await this.page.waitForTimeout(350);
    return true;
  }

  private async moveTo(x: number, y: number): Promise<void> {
    if (!this.page) return;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      await this.page.mouse.move(x, y, { steps: 1 });
      await this.page.waitForTimeout(25);
    }
  }

  private async tryLogin(username: string, password: string): Promise<void> {
    if (!this.page) return;
    const page = this.page;
    const pass = page.locator('input[type="password"]').first();
    const hasForm = async () => (await pass.count()) > 0;
    // The start page is often a marketing page that only links to the sign-in screen, and a single-page app
    // draws its form a moment after the load event, so wait for either before deciding there is no form.
    await page.waitForSelector('input[type="password"], a[href]', { timeout: 6000 }).catch(() => undefined);
    if (!(await hasForm())) {
      const link = page.getByRole('link', { name: /^(sign ?in|log ?in)$/i }).first();
      if (await link.count()) {
        await link.click().catch(() => undefined);
        await page.waitForSelector('input[type="password"]', { timeout: 6000 }).catch(() => undefined);
      }
    }
    if (!(await hasForm())) return;
    const user = page
      .locator('input[type="email"], input[name*="user" i], input[name*="email" i], input[autocomplete="username"], input[type="text"]')
      .first();
    if (!(await user.count())) return;
    await user.fill(username);
    await pass.fill(password);
    await pass.press('Enter');
    // Signed in once the password box is gone; otherwise leave the page as it is.
    await page.waitForSelector('input[type="password"]', { state: 'detached', timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(600);
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function samePath(a: string, b: string): boolean {
  try {
    return new URL(a).pathname.replace(/\/$/, '') === new URL(b).pathname.replace(/\/$/, '');
  } catch {
    return a === b;
  }
}

let playwrightPromise: Promise<PlaywrightModule | null> | null = null;

export function loadPlaywright(): Promise<PlaywrightModule | null> {
  if (!playwrightPromise) {
    playwrightPromise = import('playwright')
      .then((mod) => mod)
      .catch(() => null);
  }
  return playwrightPromise;
}

export async function playwrightAvailable(): Promise<boolean> {
  return Boolean(await loadPlaywright());
}
