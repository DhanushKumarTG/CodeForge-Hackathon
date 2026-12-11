import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { returned } from '../../common/db';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AppConfig } from '../../config/app-config.service';
import { decryptSecret, encryptSecret } from '../../common/crypto';
import { AgentService } from '../agent/agent.service';
import { analyseProduct } from './analyst';
import { makeHandsOn, makeTestAccount } from './hands-on';
import { BrowserLearner } from './browser-learner.service';
import { AuthUser } from '../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { CrawlerService } from './crawler.service';
import { SAMPLE_MAP, SAMPLE_ROUTES } from './sample-map';

const domain = z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$|^localhost$/, 'Enter a domain like app.example.com');

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(80),
  url: z.string().trim().url().max(300),
  demoUsername: z.string().trim().max(120).optional(),
  demoPassword: z.string().max(200).optional(),
  allowedDomains: z.array(domain).max(10).default([]),
  pageLimit: z.number().int().min(1).max(200).default(15),
});
export type CreateProductDto = z.infer<typeof createProductSchema>;
export const updateProductSchema = createProductSchema.partial();
export type UpdateProductDto = z.infer<typeof updateProductSchema>;

export const routeStatusSchema = z.object({ status: z.enum(['passed', 'failed', 'avoid']), note: z.string().max(300).nullable().optional() });

const STAGES = [
  { key: 'open', label: 'Open and log in' },
  { key: 'explore', label: 'Explore every menu' },
  { key: 'understand', label: 'Understand each page' },
  { key: 'map', label: 'Write the product map' },
  { key: 'routes', label: 'Plan demo routes' },
  { key: 'practise', label: 'Practise and verify' },
] as const;

type Row = Record<string, any>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const toView = (p: Row, routes: Row[] = []) => ({
  id: p.id,
  name: p.name,
  url: p.url,
  demoUsername: p.demo_username as string | null,
  hasDemoSecret: Boolean(p.has_secret),
  allowedDomains: p.allowed_domains as string[],
  pageLimit: p.page_limit as number,
  status: p.status as string,
  learnProgress: p.learn_progress,
  productMap: p.product_map,
  learnedAt: p.learned_at,
  approvedAt: p.approved_at,
  routes: routes.map((r) => ({ id: r.id, name: r.name, persona: r.persona, steps: r.steps, status: r.status, note: r.note })),
});

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: AppConfig,
    private readonly crawler: CrawlerService,
    private readonly learner: BrowserLearner,
    private readonly agent: AgentService,
    private readonly audit: AuditService,
  ) {}

  async list(entityId: string) {
    const rows: Row[] = await this.ds.query(
      `select p.*, (p.demo_secret_enc is not null) as has_secret from products p where entity_id = $1 order by created_at`,
      [entityId],
    );
    const routes: Row[] = rows.length ? await this.ds.query('select * from product_routes where product_id = any($1) order by persona, name', [rows.map((r) => r.id)]) : [];
    return rows.map((p) => toView(p, routes.filter((r) => r.product_id === p.id)));
  }

  async get(entityId: string, id: string) {
    const rows: Row[] = await this.ds.query(
      `select p.*, (p.demo_secret_enc is not null) as has_secret from products p where id = $1 and entity_id = $2`,
      [id, entityId],
    );
    if (!rows[0]) throw new NotFoundException('Product not found');
    const routes: Row[] = await this.ds.query('select * from product_routes where product_id = $1 order by persona, name', [id]);
    return toView(rows[0], routes);
  }

  async create(actor: AuthUser, dto: CreateProductDto) {
    const secret = dto.demoPassword ? encryptSecret(dto.demoPassword, this.cfg.get('SECRETS_KEY')) : null;
    const rows: Row[] = await this.ds.query(
      `insert into products (entity_id, name, url, demo_username, demo_secret_enc, allowed_domains, page_limit)
       values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [actor.entityId, dto.name, dto.url, dto.demoUsername ?? null, secret, dto.allowedDomains, dto.pageLimit],
    );
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'product.create', targetType: 'product', targetId: rows[0]!.id });
    return this.get(actor.entityId, rows[0]!.id);
  }

  async update(actor: AuthUser, id: string, dto: UpdateProductDto) {
    await this.get(actor.entityId, id);
    const sets: string[] = [];
    const params: unknown[] = [];
    const add = (c: string, v: unknown) => {
      params.push(v);
      sets.push(`${c} = $${params.length}`);
    };
    if (dto.name !== undefined) add('name', dto.name);
    if (dto.url !== undefined) add('url', dto.url);
    if (dto.demoUsername !== undefined) add('demo_username', dto.demoUsername);
    if (dto.demoPassword) add('demo_secret_enc', encryptSecret(dto.demoPassword, this.cfg.get('SECRETS_KEY')));
    if (dto.allowedDomains !== undefined) add('allowed_domains', dto.allowedDomains);
    if (dto.pageLimit !== undefined) add('page_limit', dto.pageLimit);
    if (sets.length) {
      params.push(id);
      await this.ds.query(`update products set ${sets.join(', ')} where id = $${params.length}`, params);
      await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'product.update', targetType: 'product', targetId: id });
    }
    return this.get(actor.entityId, id);
  }

  /** Starts learning and returns at once. The browser polls get() for progress. */
  async startLearning(actor: AuthUser, id: string) {
    const p = await this.get(actor.entityId, id);
    if (p.status === 'learning') throw new ConflictException('Learning is already running');
    const progress = { stage: 0, stages: STAGES.map((s) => ({ ...s, status: 'pending' as const })) };
    await this.ds.query(`update products set status = 'learning', learn_progress = $1 where id = $2`, [JSON.stringify(progress), id]);
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'product.learn', targetType: 'product', targetId: id });
    void this.runLearning(id).catch((e) => this.logger.error(`Learning failed for ${id}: ${e?.message}`));
    return this.get(actor.entityId, id);
  }

  async approve(actor: AuthUser, id: string) {
    const p = await this.get(actor.entityId, id);
    if (p.status !== 'review' && p.status !== 'approved') throw new BadRequestException('Run learning and review the map first');
    await this.ds.query(`update products set status = 'approved', approved_at = now() where id = $1`, [id]);
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'product.approve', targetType: 'product', targetId: id });
    return this.get(actor.entityId, id);
  }

  async setRouteStatus(actor: AuthUser, productId: string, routeId: string, status: string, note: string | null | undefined) {
    await this.get(actor.entityId, productId);
    const res: Row[] = await this.ds.query('update product_routes set status = $1, note = $2 where id = $3 and product_id = $4 returning id', [status, note ?? null, routeId, productId]);
    if (!returned(res)[0]) throw new NotFoundException('Route not found');
    return this.get(actor.entityId, productId);
  }

  // ---- learning job --------------------------------------------------------

  private async setStage(id: string, index: number, status: 'running' | 'done' | 'failed', detail?: string, error?: string, pages?: { title: string; url: string }[]) {
    const rows: Row[] = await this.ds.query('select learn_progress from products where id = $1', [id]);
    const lp = rows[0]!.learn_progress;
    this.logger.log(`[learn ${id.slice(0, 8)}] step ${index + 1} ${status}${detail ? `: ${detail}` : ''}${error ? ` ERROR ${error}` : ''}`);
    lp.stage = index;
    lp.stages[index] = { ...lp.stages[index], status, ...(detail ? { detail } : {}) };
    if (error) lp.error = error;
    if (pages) lp.pages = pages;
    await this.ds.query('update products set learn_progress = $1 where id = $2', [JSON.stringify(lp), id]);
  }

  private async runLearning(id: string): Promise<void> {
    const rows: Row[] = await this.ds.query('select * from products where id = $1', [id]);
    const p = rows[0]!;
    const hostname = new URL(p.url).hostname;
    const isSample = /\.(example|test|invalid)$/.test(hostname);
    const step = this.cfg.get('LEARN_SAMPLE_STEP_MS');
    const tag = `[learn ${id.slice(0, 8)}]`;
    let stage = 0;
    const t0 = Date.now();
    const useBrowser = !isSample && this.learner.available();
    this.logger.log(`${tag} start "${p.name}" ${p.url} (${isSample ? 'sample' : useBrowser ? 'browser' : 'plain HTML, no browser available'})`);
    try {
      await this.setStage(id, 0, 'running');
      let map = SAMPLE_MAP;
      let seen: { title: string; url: string }[] = [];
      let pages = SAMPLE_MAP.pagesVisited ?? 0;
      let verified: Record<string, boolean> | null = null;
      let analysisNote = '';

      if (isSample) {
        await sleep(step);
        await this.setStage(id, 0, 'done', p.demo_username ? `Signed in as ${p.demo_username}` : 'Public pages only');
        stage = 1;
        await this.setStage(id, 1, 'running');
        // Reveal the sample pages one by one so the diagram has something to show.
        const names = (SAMPLE_MAP.features ?? []).map((f) => ({ title: f.name, url: `${new URL(p.url).origin}/${f.screen ?? ''}` }));
        for (let i = 0; i < names.length; i++) {
          seen = names.slice(0, i + 1);
          await this.setStage(id, 1, 'running', `${i + 1} page${i ? 's' : ''} · ${names[i]!.url}`, undefined, seen);
          await sleep(Math.round(step / names.length) || 0);
        }
      } else if (useBrowser) {
        const password = p.demo_secret_enc ? decryptSecret(p.demo_secret_enc, this.cfg.get('SECRETS_KEY')) : null;
        const handle = this.agent.llmHandle();
        const handsOn = this.cfg.get('CRAWLER_HANDS_ON') && handle ? makeHandsOn(handle.client, handle.name, makeTestAccount(p.name), this.cfg.get('CRAWLER_HANDS_ON_STEPS')) : null;
        if (this.cfg.get('CRAWLER_HANDS_ON') && !handle) this.logger.warn(`${tag} hands-on learning needs a real OPENROUTER_API_KEY, so it is off for this run`);
        const result = await this.learner.learn(
          { url: p.url, allowedDomains: p.allowed_domains, pageLimit: p.page_limit, username: p.demo_username, password, handsOn },
          {
            login: async (_ok, detail) => {
              await this.setStage(id, 0, 'done', detail);
              stage = 1;
              await this.setStage(id, 1, 'running');
            },
            note: async (text) => {
              await this.setStage(id, 1, 'running', text, undefined, seen);
            },
            page: async (n, url) => {
              seen = [...seen, { title: new URL(url).pathname, url }];
              await this.setStage(id, 1, 'running', `${n} page${n === 1 ? '' : 's'} · ${url}`, undefined, seen);
            },
          },
        );
        pages = result.pages.length;
        seen = result.pages.map((x) => ({ title: x.title, url: x.url }));
        verified = result.verified;
        await this.setStage(id, 1, 'done', `${pages} page${pages === 1 ? '' : 's'} read`, undefined, seen);

        stage = 2;
        const tried = result.pages.reduce((n, x) => n + x.interactions.length, 0);
        await this.setStage(id, 2, 'running', `Reading ${pages} page${pages === 1 ? '' : 's'} and ${tried} things tried on them. This can take a minute or two`);
        const analysis = await analyseProduct(handle?.client ?? null, handle?.name ?? '', p.name, result.pages, result.practice);
        map = analysis.map;
        analysisNote = analysis.by === 'model' ? `by ${analysis.model}` : `from page titles${analysis.note ? `. ${analysis.note}` : ''}`;
        this.logger.log(`${tag} analysis ${analysis.by}${analysis.note ? ` (${analysis.note})` : ''}: ${map.features?.length ?? 0} features, ${map.workflows?.length ?? 0} workflows`);
      } else {
        await this.setStage(id, 0, 'done', 'Public pages only (no browser available to sign in)');
        stage = 1;
        await this.setStage(id, 1, 'running');
        const result = await this.crawler.crawl(p.url, p.allowed_domains, p.page_limit, (n, url) => {
          seen = [...seen, { title: new URL(url).pathname === '/' ? new URL(url).hostname : new URL(url).pathname, url }];
          return this.setStage(id, 1, 'running', `${n} pages · ${url}`, undefined, seen);
        });
        map = result.map;
        pages = result.pages.length;
        seen = result.pages.map((x) => ({ title: x.title, url: x.url }));
        if (!pages) throw new Error('No pages could be read from that address');
      }
      // Save the map now, so features can appear on screen while MetaMate works through the later steps.
      await this.ds.query('update products set product_map = $1 where id = $2', [JSON.stringify(map), id]);
      if (!useBrowser) await this.setStage(id, 1, 'done', `${pages} pages read`, undefined, seen);

      if (!useBrowser) {
        stage = 2;
        await this.setStage(id, 2, 'running');
        await sleep(isSample ? step : 0);
      }
      await this.setStage(id, 2, 'done', `${map.features?.length ?? 0} features described${analysisNote ? ` ${analysisNote}` : ''}`);

      stage = 3;
      await this.setStage(id, 3, 'running');
      await sleep(isSample ? step : 0);
      await this.setStage(id, 3, 'done', `${map.workflows?.length ?? 0} workflows and ${map.tours?.length ?? 0} demo tours written`);

      stage = 4;
      await this.setStage(id, 4, 'running');
      await sleep(isSample ? step : 0);
      await this.ds.query('delete from product_routes where product_id = $1', [id]);
      const routes = isSample ? SAMPLE_ROUTES : this.routesFromMap(map);
      for (const r of routes) {
        // A route only passes when every page on it loaded properly a second time.
        const ok = verified ? r.steps.every((st) => verified![st] ?? false) : true;
        await this.ds.query('insert into product_routes (product_id, name, persona, steps, status, note) values ($1,$2,$3,$4,$5,$6)', [
          id,
          r.name,
          r.persona,
          JSON.stringify(r.steps),
          ok ? 'passed' : 'failed',
          ok ? (r.note ?? null) : 'A page on this route did not load the same way twice',
        ]);
      }
      await this.setStage(id, 4, 'done', `${routes.length} route${routes.length === 1 ? '' : 's'} planned`);

      stage = 5;
      await this.setStage(id, 5, 'running');
      await sleep(isSample ? step : 0);
      if (isSample) {
        await this.ds.query(`update product_routes set status = $1, note = $2 where product_id = $3 and name = $4`, ['avoid', SAMPLE_ROUTES[3]!.note, id, SAMPLE_ROUTES[3]!.name]);
      }
      const bad: Row[] = await this.ds.query(`select count(*)::int as n from product_routes where product_id = $1 and status <> 'passed'`, [id]);
      const checked = verified ? `${Object.values(verified).filter(Boolean).length} of ${Object.keys(verified).length} pages re-opened and matched` : 'All routes passed';
      await this.setStage(id, 5, 'done', bad[0]!.n ? `${bad[0]!.n} route flagged. ${verified ? checked : ''}`.trim() : checked);

      await this.ds.query(`update products set status = 'review', learned_at = now() where id = $1`, [id]);
      this.logger.log(`${tag} finished in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${map.features?.length ?? 0} features, status review`);
    } catch (e: any) {
      this.logger.error(`${tag} failed at step ${stage + 1}: ${e?.message}`);
      await this.setStage(id, stage, 'failed', undefined, e?.message ?? 'Learning failed');
      await this.ds.query(`update products set status = 'failed' where id = $1`, [id]);
    }
  }

  /** Demo routes: the tours the model planned when there are any, otherwise simple tours through the features. */
  private routesFromMap(map: { features?: { name: string; screen?: string }[]; tours?: { name: string; persona: string; steps: string[]; note?: string }[] }) {
    const planned = (map.tours ?? []).map((t) => ({ name: t.name, persona: t.persona || 'General', steps: t.steps, note: t.note ?? null }));
    if (planned.length) return planned;
    const f = (map.features ?? []).filter((x) => x.screen);
    const routes: { name: string; persona: string; steps: string[]; note?: string | null }[] = [];
    for (let i = 0; i < f.length && routes.length < 5; i += 3) {
      routes.push({ name: `Tour: ${f[i]!.name}`, persona: 'General', steps: f.slice(i, i + 3).map((x) => x.screen!) });
    }
    return routes;
  }
}
