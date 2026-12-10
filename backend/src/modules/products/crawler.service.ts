import { Injectable, Logger } from '@nestjs/common';
import * as cheerio from 'cheerio';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { AppConfig } from '../../config/app-config.service';
import type { ProductMap } from '../../database/entities';

export interface CrawlResult {
  pages: { url: string; title: string; purpose: string; headings: string[]; links: number; forms: number }[];
  map: ProductMap;
}

function isPrivateAddress(ip: string): boolean {
  if (ip === '::1' || ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
  const p = ip.split('.').map(Number);
  if (p.length !== 4) return false;
  const [a, b] = p as [number, number, number, number];
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/**
 * Read-only exploration of a product: follows links inside the allowed domains, up to a page
 * limit, and writes down what each page is for. Never submits forms or follows anything outside
 * the allow-list, and refuses private addresses unless the settings allow them.
 */
@Injectable()
export class CrawlerService {
  private readonly log = new Logger('Crawler');

  constructor(private readonly cfg: AppConfig) {}

  async assertReachableTarget(url: URL): Promise<void> {
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https addresses can be explored');
    if (this.cfg.get('CRAWLER_ALLOW_PRIVATE_HOSTS')) return;
    const addrs = isIP(url.hostname) ? [{ address: url.hostname }] : await lookup(url.hostname, { all: true });
    if (addrs.some((a) => isPrivateAddress(a.address))) throw new Error('Private network addresses are not allowed');
  }

  async crawl(startUrl: string, allowedDomains: string[], pageLimit: number, onPage: (n: number, url: string) => Promise<void>): Promise<CrawlResult> {
    const start = new URL(startUrl);
    const allowed = new Set([start.hostname, ...allowedDomains]);
    const limit = Math.min(pageLimit, this.cfg.get('CRAWLER_PAGE_LIMIT'));
    const queue: string[] = [start.toString()];
    const seen = new Set<string>(queue);
    const pages: CrawlResult['pages'] = [];
    this.log.log(`Start ${start.origin} (limit ${limit}, allowed ${[...allowed].join(', ')})`);

    while (queue.length && pages.length < limit) {
      const next = queue.shift()!;
      let html: string;
      try {
        const url = new URL(next);
        await this.assertReachableTarget(url);
        const t0 = Date.now();
        const res = await fetch(url, {
          redirect: 'follow',
          headers: { 'user-agent': 'MetaMateLearner/1.0 (read-only)' },
          signal: AbortSignal.timeout(this.cfg.get('CRAWLER_TIMEOUT_MS')),
        });
        this.log.log(`GET ${next} -> ${res.status} ${res.headers.get('content-type') ?? ''} ${Date.now() - t0}ms`);
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) {
          this.log.warn(`Skipped ${next}: not an HTML page`);
          continue;
        }
        html = (await res.text()).slice(0, 1_000_000);
      } catch (e) {
        this.log.warn(`Could not read ${next}: ${(e as Error).message}`);
        if (pages.length === 0 && next === start.toString()) throw e;
        continue;
      }

      const $ = cheerio.load(html);
      $('script,style,noscript').remove();
      const title = ($('title').first().text() || $('h1').first().text() || next).trim().slice(0, 120);
      const desc = ($('meta[name="description"]').attr('content') || $('p').first().text() || '').trim().replace(/\s+/g, ' ').slice(0, 200);
      const headings = $('h1,h2,h3')
        .map((_, el) => $(el).text().trim().replace(/\s+/g, ' '))
        .get()
        .filter(Boolean)
        .slice(0, 8);
      pages.push({ url: next, title, purpose: desc || `Page titled "${title}"`, headings, links: $('a[href]').length, forms: $('form').length });
      this.log.log(`Read page ${pages.length}: "${title}" (${headings.length} headings, ${$('a[href]').length} links, ${$('form').length} forms)`);
      await onPage(pages.length, next);

      $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) return;
        try {
          const u = new URL(href, next);
          u.hash = '';
          if (allowed.has(u.hostname) && !seen.has(u.toString()) && seen.size < limit * 4) {
            seen.add(u.toString());
            queue.push(u.toString());
          }
        } catch {
          /* ignore malformed links */
        }
      });
    }

    this.log.log(`Finished: ${pages.length} page(s), ${queue.length} queued link(s) left unread`);
    const features = pages.map((p) => ({
      name: p.title,
      purpose: p.purpose,
      screen: new URL(p.url).pathname,
      keywords: [...new Set([...p.title, ...p.headings.join(' ')].join('').toLowerCase().match(/[a-z]{4,}/g) ?? [])].slice(0, 12),
    }));
    return {
      pages,
      map: {
        source: 'crawled',
        pagesVisited: pages.length,
        features,
        workflows: pages.filter((p) => p.forms > 0).map((p) => ({ name: `Use the form on ${p.title}`, steps: ['Open the page', 'Review the form fields', 'Fill in sample data'] })),
        vocabulary: [],
        avoid: [],
      },
    };
  }
}
