/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { Injectable, Logger } from '@nestjs/common';
import { existsSync } from 'fs';
import type { Browser, Page } from 'puppeteer-core';
import { AppConfig } from '../../config/app-config.service';

export interface PageDigest {
  url: string;
  path: string;
  title: string;
  headings: string[];
  menu: string[];
  buttons: string[];
  fields: string[];
  text: string;
  /** True when the page loaded, showed content and did not bounce back to the sign-in screen. */
  ok: boolean;
  afterLogin: boolean;
}

export interface PageElement {
  id: number;
  tag: string;
  type: string;
  label: string;
  value: string;
  options?: string[];
  href?: string;
  disabled: boolean;
}

export interface PageState {
  url: string;
  title: string;
  headings: string[];
  text: string;
  alert: string;
  elements: PageElement[];
}

export interface Step {
  action: 'click' | 'type' | 'select' | 'goto' | 'done';
  id?: number;
  text?: string;
  url?: string;
  why?: string;
}

export interface TestAccount {
  name: string;
  username: string;
  email: string;
  password: string;
  company: string;
}

/** Lets a model operate the product like a person. The learner does the clicking, the model does the choosing. */
export interface HandsOn {
  decide(phase: 'account' | 'data', state: PageState, history: string[], known: string[]): Promise<Step | null>;
  account: TestAccount;
  maxSteps: number;
}

export interface LearnCallbacks {
  login(ok: boolean, detail: string): Promise<void>;
  page(n: number, url: string): Promise<void>;
}

export interface LearnResult {
  pages: PageDigest[];
  loggedIn: boolean;
  loginDetail: string;
  /** Pages that loaded the same way a second time. */
  verified: Record<string, boolean>;
  /** What was tried by hand and what happened, in order. Empty unless hands-on. */
  practice: string[];
}

const CHROME_PATHS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

/** /calls/8f2a… and /calls/42 are the same kind of screen, so they share one key and are read once. */
const pageKey = (pathname: string) =>
  pathname
    .replace(/\/+$/, '')
    .split('/')
    .map((seg) => (/^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(seg) || /^\d{2,}$/.test(seg) ? ':id' : seg))
    .join('/') || '/';

/** The hands-on learner never signs out, deletes, or touches the account's own password. */
const NEVER_CLICK = /log ?out|sign ?out|delete|remove|deactivate|close account|change password|reset password/i;

/** More than one tab at a time logs the browser out of some apps, so verification is one page at a time. */
const VERIFY_TABS = 1;

/** Once signed in, the sign-up and sign-in screens are done with. Going back only creates duplicates. */
const AUTH_PAGE = /\/(sign-?up|register|sign-?in|log-?in)\b/i;

const SKIP_LINK = /log ?out|sign ?out|delete|remove|unsubscribe|^mailto:|^tel:|^javascript:/i;

/**
 * Learns a product the way a person would: opens it in a real browser, signs in with the demo
 * login, follows the menu to every screen and writes down what each one shows. It is read-only:
 * after sign-in every request that could change data (POST, PUT, PATCH, DELETE) is blocked, and it
 * never leaves the allowed domains.
 */
@Injectable()
export class BrowserLearner {
  private readonly log = new Logger('Learner');
  constructor(private readonly cfg: AppConfig) {}

  executable(): string | null {
    const set = this.cfg.get('CRAWLER_BROWSER_PATH');
    if (set) return existsSync(set) ? set : null;
    return CHROME_PATHS.find((p) => existsSync(p)) ?? null;
  }

  available(): boolean {
    return this.cfg.get('CRAWLER_BROWSER') && this.executable() !== null;
  }

  async learn(opt: { url: string; allowedDomains: string[]; pageLimit: number; username?: string | null; password?: string | null; handsOn?: HandsOn | null }, cb: LearnCallbacks): Promise<LearnResult> {
    const puppeteer = await import('puppeteer-core');
    const start = new URL(opt.url);
    const allowed = new Set([start.hostname, ...opt.allowedDomains]);
    const limit = Math.min(opt.pageLimit, this.cfg.get('CRAWLER_PAGE_LIMIT'));
    const navTimeout = this.cfg.get('CRAWLER_NAV_TIMEOUT_MS');
    this.log.log(`Opening ${start.origin} in a browser (limit ${limit}, ${opt.handsOn ? 'hands-on' : opt.username ? 'with demo login' : 'no login'})`);

    const browser: Browser = await puppeteer.launch({ executablePath: this.executable()!, headless: true, args: ['--no-first-run', '--disable-gpu'] });
    try {
      const page = await browser.newPage();
      // Some build tools wrap named functions in a helper that does not exist inside the page.
      await page.evaluateOnNewDocument('window.__name = (f) => f;');
      await page.setViewport({ width: 1366, height: 900 });
      await page.setUserAgent('MetaMateLearner/1.0 (read-only)');
      let readOnly = false;
      // Every tab gets the same guard: stay on the allowed domains, and never write once signed in.
      const guard = async (pg: Page) => {
        await pg.setRequestInterception(true);
        pg.on('request', (req) => {
          try {
            const host = new URL(req.url()).hostname;
            const isPage = req.resourceType() === 'document' || req.resourceType() === 'xhr' || req.resourceType() === 'fetch';
            if (isPage && !allowed.has(host) && !req.url().startsWith('data:')) return void req.abort();
            if (readOnly && !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) {
              this.log.warn(`Blocked ${req.method()} ${req.url()} (read-only)`);
              return void req.abort();
            }
          } catch {
            /* fall through */
          }
          void req.continue();
        });
      };
      await guard(page);

      await this.open(page, start.toString(), navTimeout);
      const pages: PageDigest[] = [];
      const seenPaths = new Set<string>();
      let afterLogin = false;

      // ---- sign in
      let loggedIn = false;
      let loginDetail = 'No login form found, public pages only';
      const practice: string[] = [];
      const capture = async (): Promise<void> => {
        const key = pageKey(new URL(page.url()).pathname);
        if (seenPaths.has(key) || !allowed.has(new URL(page.url()).hostname) || pages.length >= limit) return;
        const d = await this.digest(page, afterLogin);
        if (!d.ok) return;
        seenPaths.add(key);
        pages.push(d);
        this.log.log(`Page ${pages.length} (found by doing): ${d.path} "${d.title}"`);
        await cb.page(pages.length, d.url);
      };

      if (opt.handsOn) {
        // Start from sign-up, as a new customer would, then sign in with that account.
        const acct = opt.handsOn.account;
        const r = await this.drive(page, 'account', opt.handsOn, Math.min(18, opt.handsOn.maxSteps), practice, [], navTimeout, allowed, capture);
        const inside = !(await page.$('input[type=password]')) && new URL(page.url()).pathname !== '/';
        if (inside) {
          loggedIn = true;
          afterLogin = true;
          loginDetail = `Signed up a test account (${acct.email}) and signed in${r.steps ? ` in ${r.steps} steps` : ''}`;
        }
      }
      if (!loggedIn && opt.username && opt.password) {
        if (opt.handsOn) await this.open(page, start.toString(), navTimeout).catch(() => undefined);
        const r = await this.signIn(page, start, opt.username, opt.password, navTimeout);
        loggedIn = r.ok;
        loginDetail = opt.handsOn ? `Sign-up did not finish, so the saved demo login was used. ${r.detail}` : r.detail;
        afterLogin = r.ok;
      } else if (!loggedIn && opt.username) loginDetail = 'A username is saved but no password, so public pages only';
      this.log.log(`Login: ${loginDetail}`);
      readOnly = !opt.handsOn;
      await cb.login(loggedIn, loginDetail);

      // ---- explore
      const queue: string[] = [page.url()];
      if (page.url() !== start.toString()) queue.push(start.toString());
      while (queue.length && pages.length < limit) {
        const next = queue.shift()!;
        const u = new URL(next);
        const key = pageKey(u.pathname);
        if (seenPaths.has(key)) continue;
        seenPaths.add(key);
        const t0 = Date.now();
        try {
          if (page.url() !== next) await this.open(page, next, navTimeout);
        } catch (e) {
          this.log.warn(`Could not open ${next}: ${(e as Error).message}`);
          continue;
        }
        let d = await this.digest(page, afterLogin);
        if (!d.ok) {
          // A slow screen may not have drawn yet. Give it one more chance before calling it broken.
          await this.settle(page, 4000);
          d = await this.digest(page, afterLogin);
        }
        pages.push(d);
        this.log.log(`Page ${pages.length}: ${d.path} "${d.title}" ${d.ok ? 'ok' : 'NOT ok'} (${d.headings.length} headings, ${d.menu.length} menu items, ${d.buttons.length} buttons, ${d.text.length} chars, ${Date.now() - t0}ms)`);
        await cb.page(pages.length, d.url);

        const links: string[] = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => ({ h: (a as HTMLAnchorElement).href, t: (a.textContent ?? '').trim() })).map((x) => `${x.h}\u0001${x.t}`));
        for (const raw of links) {
          const [href, text = ''] = raw.split('\u0001');
          try {
            const l = new URL(href!);
            l.hash = '';
            const lk = pageKey(l.pathname);
            if (!allowed.has(l.hostname) || !/^https?:$/.test(l.protocol) || SKIP_LINK.test(`${l.pathname} ${text}`) || seenPaths.has(lk)) continue;
            // Query strings add noise (the same screen with another filter), so one visit per path.
            queue.push(l.origin + l.pathname);
          } catch {
            /* ignore malformed links */
          }
        }
      }
      // ---- hands-on: use each section the way a customer would and see what happens
      if (opt.handsOn && loggedIn) {
        const budget = Math.max(5, opt.handsOn.maxSteps - 18);
        const known = pages.filter((x) => x.afterLogin).map((x) => x.path);
        await this.drive(page, 'data', opt.handsOn, budget, practice, known, navTimeout, allowed, capture);
      }
      if (pages.length === 0) throw new Error('The browser opened the address but found nothing to read');

      // ---- verify: open every page a second time and check it still loads with content
      // and does not bounce back to the sign-in screen. Headings can change (greetings, names), so titles are not compared.
      const verified: Record<string, boolean> = {};
      const todo = [...pages];
      const tv = Date.now();
      await Promise.all(
        Array.from({ length: Math.min(VERIFY_TABS, todo.length) }, async () => {
          const tab = await browser.newPage();
          await tab.setUserAgent('MetaMateLearner/1.0 (read-only)');
          await tab.evaluateOnNewDocument('window.__name = (f) => f;');
          await guard(tab);
          try {
            for (let p = todo.shift(); p; p = todo.shift()) {
              try {
                await this.open(tab, p.url, navTimeout);
                let again = await this.digest(tab, afterLogin);
                if (!again.ok) {
                  await this.settle(tab, 4000);
                  again = await this.digest(tab, afterLogin);
                }
                verified[p.path] = p.ok && again.ok;
                if (!verified[p.path]) this.log.warn(`Verify failed on ${p.path}: first ok=${p.ok}, second ok=${again.ok}`);
              } catch (e) {
                verified[p.path] = false;
                this.log.warn(`Verify failed on ${p.path}: ${(e as Error).message}`);
              }
            }
          } finally {
            await tab.close().catch(() => undefined);
          }
        }),
      );
      this.log.log(`Verified ${Object.values(verified).filter(Boolean).length}/${pages.length} pages in ${Date.now() - tv}ms`);
      return { pages, loggedIn, loginDetail, verified, practice };
    } finally {
      await browser.close().catch(() => undefined);
    }
  }

  /** Lists what a person could click or type into right now, numbered so the model can point at one. */
  private async observe(page: Page): Promise<PageState> {
    return page.evaluate(() => {
      const vis = (e: Element) => {
        const r = (e as HTMLElement).getBoundingClientRect();
        const st = getComputedStyle(e as HTMLElement);
        return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
      };
      document.querySelectorAll('[data-mm]').forEach((e) => e.removeAttribute('data-mm'));
      const picked = [...document.querySelectorAll('a[href],button,input,select,textarea,[role=button],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=switch]')].filter(vis).slice(0, 70);
      const elements = picked.map((e, i) => {
        e.setAttribute('data-mm', String(i));
        const el = e as HTMLInputElement;
        const tag = e.tagName.toLowerCase();
        const label = (e.getAttribute('aria-label') || (el.labels?.[0]?.textContent ?? '') || e.textContent || el.placeholder || el.name || '').replace(/\s+/g, ' ').trim().slice(0, 70);
        const isPw = el.type === 'password';
        return {
          id: i,
          tag,
          type: el.type || e.getAttribute('role') || '',
          label: label || el.placeholder || el.name || tag,
          value: isPw ? (el.value ? '(filled)' : '') : tag === 'input' || tag === 'textarea' || tag === 'select' ? String(el.value ?? '').slice(0, 40) : '',
          ...(tag === 'select' ? { options: [...(e as HTMLSelectElement).options].map((o) => o.text.trim()).slice(0, 10) } : {}),
          ...(tag === 'a' ? { href: (e as HTMLAnchorElement).pathname } : {}),
          disabled: !!el.disabled || e.getAttribute('aria-disabled') === 'true',
        };
      });
      const alert = [...document.querySelectorAll('[role=alert],[class*=error i],[class*=Mui-error]')].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').slice(0, 200);
      return {
        url: location.href,
        title: document.title,
        headings: [...document.querySelectorAll('h1,h2,h3')].filter(vis).map((h) => (h.textContent ?? '').trim()).slice(0, 6),
        text: ((document.querySelector('main') ?? document.body).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 700),
        alert,
        elements,
      };
    });
  }

  /** The model drives, one action at a time, until it says it is done or runs out of steps. */
  private async drive(page: Page, phase: 'account' | 'data', h: HandsOn, maxSteps: number, practice: string[], known: string[], navTimeout: number, allowed: Set<string>, capture: () => Promise<void>): Promise<{ steps: number }> {
    const history: string[] = [];
    const fill = (t: string) =>
      t
        .replace(/\{NAME\}/g, h.account.name)
        .replace(/\{USERNAME\}/g, h.account.username)
        .replace(/\{EMAIL\}/g, h.account.email)
        .replace(/\{PASSWORD\}/g, h.account.password)
        .replace(/\{COMPANY\}/g, h.account.company);
    let steps = 0;
    let same = 0;
    for (; steps < maxSteps; steps++) {
      const state = await this.observe(page);
      let step: Step | null = null;
      try {
        step = await h.decide(phase, state, history.slice(-14), known);
      } catch (e) {
        this.log.warn(`[${phase}] the model could not choose a step: ${(e as Error).message}`);
      }
      if (!step || step.action === 'done') {
        const why = step?.why ?? 'no further action';
        this.log.log(`[${phase}] done after ${steps} steps: ${why}`);
        practice.push(`(${phase}) finished: ${why}`);
        break;
      }
      const el = step.id !== undefined ? state.elements.find((x) => x.id === step!.id) : undefined;
      const text = step.text !== undefined ? fill(step.text) : undefined;
      const shown = step.text !== undefined && /password/i.test(el?.label ?? '') ? '••••••' : step.text;
      const before = page.url();
      let outcome = '';
      try {
        if (step.action === 'goto') {
          const u = new URL(step.url ?? '', page.url());
          if (phase === 'data' && AUTH_PAGE.test(u.pathname)) throw new Error('you are already signed in, do not go back to sign-up or sign-in');
          if (!allowed.has(u.hostname)) throw new Error('that address is outside the allowed domains');
          await this.open(page, u.toString(), navTimeout);
        } else if (!el) {
          throw new Error(`there is no element [${step.id}] on this screen`);
        } else if (el.disabled) {
          throw new Error(`[${el.id}] "${el.label}" is disabled (fill the required fields first)`);
        } else if (phase === 'data' && step.action === 'click' && ((el.href && AUTH_PAGE.test(el.href)) || /^(sign ?up|create (an )?account|log ?in|sign ?in)$/i.test(el.label))) {
          throw new Error(`"${el.label}" leads back to sign-up or sign-in, and you are already signed in`);
        } else if (step.action === 'click' && NEVER_CLICK.test(el.label)) {
          throw new Error(`"${el.label}" is off limits (no sign-out, delete or password changes)`);
        } else {
          const handle = await page.$(`[data-mm="${el.id}"]`);
          if (!handle) throw new Error('that element disappeared');
          if (step.action === 'click') await handle.click();
          else if (step.action === 'type') {
            await handle.click({ count: 3 });
            await page.keyboard.press('Backspace');
            await handle.type(text ?? '', { delay: 4 });
          } else if (step.action === 'select') await page.select(`[data-mm="${el.id}"]`, text ?? '');
          await this.settle(page, 2500);
        }
      } catch (e) {
        outcome = `FAILED: ${(e as Error).message}`;
      }
      if (!outcome) {
        const after = await this.observe(page).catch(() => null);
        const moved = page.url() !== before ? ` Now at ${new URL(page.url()).pathname}.` : '';
        outcome = `ok.${moved}${after?.alert ? ` The page says: "${after.alert}".` : ''}`;
        await capture().catch(() => undefined);
      }
      const line = `${step.action}${el ? ` [${el.id}] "${el.label}"` : step.url ? ` ${step.url}` : ''}${shown ? ` with "${shown}"` : ''}${step.why ? ` (${step.why})` : ''} -> ${outcome}`;
      history.push(line);
      practice.push(`(${phase}) ${line}`);
      this.log.log(`[${phase}] step ${steps + 1}: ${line}`);
      // A model that repeats itself is stuck; stop rather than burn the budget.
      same = history.length > 1 && history[history.length - 2]!.split('->')[0] === line.split('->')[0] ? same + 1 : 0;
      if (same >= 3) {
        practice.push(`(${phase}) stopped: repeating the same action`);
        break;
      }
    }
    return { steps };
  }

  async open(page: Page, url: string, timeout: number): Promise<void> {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
    await this.settle(page);
  }

  /**
   * Waits until the screen has finished drawing: it has a heading and real text, and the text stopped
   * changing. Watching the page itself is more reliable than watching the network, which dev servers
   * and polling screens keep busy.
   */
  async settle(page: Page, maxMs = 5000): Promise<void> {
    const t0 = Date.now();
    let last = -1;
    let stable = 0;
    while (Date.now() - t0 < maxMs) {
      const s = await page
        .evaluate(() => ({ len: (document.body?.innerText ?? '').trim().length, h: !!document.querySelector('h1,h2'), busy: !!document.querySelector('[role=progressbar]') }))
        .catch(() => ({ len: 0, h: false, busy: false }));
      // Live screens (timers, polling) keep changing a little, so a small drift still counts as steady.
      stable = s.len > 40 && Math.abs(s.len - last) <= Math.max(8, s.len * 0.03) && !s.busy ? stable + 1 : 0;
      last = s.len;
      if (stable >= 2 && (s.h || Date.now() - t0 > 2500)) return;
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async signIn(page: Page, start: URL, username: string, password: string, timeout: number): Promise<{ ok: boolean; detail: string }> {
    const hasPassword = () => page.$('input[type=password]');
    // The sign-in box, or a link to it, appears once the page has drawn itself.
    await page.waitForSelector('input[type=password], a[href]', { timeout: 6000 }).catch(() => undefined);
    if (!(await hasPassword())) {
      // The start page may only link to the sign-in screen.
      const href = await page.evaluate(() => {
        const a = [...document.querySelectorAll('a[href]')].find((x) => /log ?in|sign ?in/i.test(`${x.textContent} ${(x as HTMLAnchorElement).pathname}`));
        return a ? (a as HTMLAnchorElement).href : null;
      });
      if (href) {
        await this.open(page, href, timeout).catch(() => undefined);
        await page.waitForSelector('input[type=password]', { timeout: 6000 }).catch(() => undefined);
      }
    }
    if (!(await hasPassword())) return { ok: false, detail: 'No login form found, public pages only' };

    const before = page.url();
    const filled = await page.evaluate((user) => {
      const vis = (e: Element) => {
        const r = (e as HTMLElement).getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const inputs = [...document.querySelectorAll('input')].filter((i) => vis(i) && !['password', 'hidden', 'checkbox', 'radio', 'submit', 'button'].includes(i.type)) as HTMLInputElement[];
      const hint = (i: HTMLInputElement) => `${i.name} ${i.id} ${i.autocomplete} ${i.placeholder} ${i.type}`.toLowerCase();
      const target = inputs.find((i) => /user|email|login/.test(hint(i)) && !/workspace|company|domain|org/.test(hint(i))) ?? inputs.find((i) => !/workspace|company|domain|org/.test(hint(i)));
      if (!target) return false;
      target.focus();
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(target, user);
      target.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }, username);
    if (!filled) return { ok: false, detail: 'Found a password box but no username box' };
    const pw = (await hasPassword())!;
    await pw.focus();
    await pw.type(password, { delay: 5 });
    await page.keyboard.press('Enter');

    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 500));
      if (!(await hasPassword()) || page.url() !== before) {
        await this.settle(page, 3000);
        if (!(await hasPassword())) return { ok: true, detail: `Signed in as ${username}` };
      }
    }
    const msg: string = await page.evaluate(() => (document.querySelector('[role=alert]')?.textContent ?? '').trim().slice(0, 120));
    return { ok: false, detail: `Sign-in did not work${msg ? `: ${msg}` : ''}. Check the demo login` };
  }

  private async digest(page: Page, afterLogin: boolean): Promise<PageDigest> {
    const d = await page.evaluate(() => {
      const vis = (e: Element) => {
        const r = (e as HTMLElement).getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const texts = (sel: string, max: number, root: ParentNode = document) =>
        [...new Set([...root.querySelectorAll(sel)].filter(vis).map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 80))].slice(0, max);
      return {
        title: (document.querySelector('h1')?.textContent ?? document.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
        docTitle: document.title,
        headings: texts('h1,h2,h3', 10),
        menu: texts('nav a, aside a, [role=navigation] a, [role=tab], [role=menuitem]', 14),
        buttons: texts('button, [role=button]', 12),
        fields: [...document.querySelectorAll('input,select,textarea')].filter(vis).map((i) => ((i as HTMLInputElement).placeholder || i.getAttribute('aria-label') || (i as HTMLInputElement).name || '').trim()).filter(Boolean).slice(0, 10),
        text: ((document.querySelector('main') ?? document.body).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200),
        hasPassword: !!document.querySelector('input[type=password]'),
      };
    });
    const u = new URL(page.url());
    return {
      url: page.url(),
      path: u.pathname,
      title: d.title || d.docTitle || u.pathname,
      headings: d.headings,
      menu: d.menu,
      buttons: d.buttons,
      fields: d.fields,
      text: d.text,
      ok: d.text.length > 20 && !(afterLogin && d.hasPassword),
      afterLogin,
    };
  }
}
