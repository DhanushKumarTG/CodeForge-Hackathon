import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { returned } from '../../common/db';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AppConfig } from '../../config/app-config.service';
import { randomToken } from '../../common/crypto';
import { AuthUser } from '../../common/decorators';
import { TOPIC_LABELS, Topic } from '../../common/permissions';
import { AuditService } from '../audit/audit.service';
import { decryptSecret } from '../../common/crypto';
import { ChatTurn, agentPromisedImmediateInvite, handoffTopicFromText, isNo, isYes, wantsTeammateNow } from '../agent/agent-brain';
import { AgentService } from '../agent/agent.service';
import { fastCommand } from '../agent/fast-command';
import { AgentRuntimeService } from '../agent/runtime.service';
import { RemoteView } from './remote-view.service';
import { StreamableFile } from '@nestjs/common';
import { screensForMap } from '../products/screens';
import { Candidate, nextSlot, selectCandidates, selectFallbackOwner } from '../handoffs/selection';
import { FreeBusyService } from '../oauth/free-busy.service';
import { DEMO_SCREENS } from '../products/sample-map';
import { InsightsService } from './insights.service';
import { EventLike, buildReport, screenLabel, summarise } from './report';

type Row = Record<string, any>;

export const requestSchema = z.object({
  workspace: z.string().trim().toLowerCase().min(2).max(40),
  productId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  company: z.string().trim().max(80).optional(),
  goal: z.string().trim().max(300).optional(),
  mode: z.enum(['solo', 'team']).default('team'),
});
export type RequestDto = z.infer<typeof requestSchema>;

/** Post-call feedback, tied to the demo call the visitor just left. */
export const feedbackSchema = z.object({
  stars: z.number().int().min(1).max(5),
  narrativeSound: z.enum(['natural', 'awkward', 'clear', 'hard_to_follow']),
  phraseReaction: z.enum(['fast', 'slow', 'about_right']),
  wouldRecommend: z.boolean().optional(),
  foundUseful: z.boolean().optional(),
  comment: z.string().trim().max(1000).optional(),
});
export type FeedbackDto = z.infer<typeof feedbackSchema>;

const HIDDEN_STAGES = new Set(['offered', 'offer_closed']);
const PROSPECT_TYPES = new Set(['agent_said', 'prospect_said', 'teammate_said', 'action', 'handoff']);

const CALL_SELECT = `
  select c.*, p.name as product_name, p.url as product_url, p.product_map, p.demo_username, p.demo_secret_enc, p.allowed_domains, e.name as entity_name, e.slug as entity_slug,
         e.timezone as e_tz, to_char(e.work_start,'HH24:MI') as e_ws, to_char(e.work_end,'HH24:MI') as e_we,
         dr.expires_at as link_expires_at, dr.token as request_token
  from calls c
  join products p on p.id = c.product_id
  join entities e on e.id = c.entity_id
  left join demo_requests dr on dr.id = c.request_id`;

/**
 * Runs a demo call from the prospect's side and the teammate's side. All state lives in the
 * database, so the API stays stateless and any instance can serve any request.
 */
@Injectable()
export class CallEngine {
  private readonly log = new Logger('Call');

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: AppConfig,
    private readonly audit: AuditService,
    private readonly agent: AgentService,
    private readonly remote: RemoteView,
    private readonly runtime: AgentRuntimeService,
    private readonly insights: InsightsService,
    private readonly freeBusy: FreeBusyService,
  ) {}

  // ---------------------------------------------------------------- loading

  private async loadByToken(token: string): Promise<Row> {
    const rows: Row[] = await this.ds.query(`${CALL_SELECT} where dr.token = $1`, [token]);
    const c = rows[0];
    if (!c) throw new NotFoundException('This demo link is not valid');
    if (c.status !== 'ended' && new Date(c.link_expires_at) < new Date()) throw new NotFoundException('This demo link has expired');
    return c;
  }

  private async loadById(id: string, entityId: string): Promise<Row> {
    const rows: Row[] = await this.ds.query(`${CALL_SELECT} where c.id = $1 and c.entity_id = $2`, [id, entityId]);
    if (!rows[0]) throw new NotFoundException('Call not found');
    return rows[0];
  }

  private atSec(c: Row): number {
    return c.started_at ? Math.max(0, Math.floor((Date.now() - new Date(c.started_at).getTime()) / 1000)) : 0;
  }

  private async bootRuntime(c: Row): Promise<void> {
    let password: string | null = null;
    try {
      if (c.demo_secret_enc) password = decryptSecret(c.demo_secret_enc, this.cfg.get('SECRETS_KEY'));
    } catch {
      password = null;
    }
    await this.runtime.attach({
      callId: c.id,
      productName: c.product_name,
      productUrl: c.product_url,
      productMap: c.product_map,
      demoUsername: c.demo_username,
      demoPassword: password,
    });
  }

  private async add(c: Row, type: string, body: string, extra: { topic?: string | null; screen?: string | null; meta?: Record<string, unknown> } = {}): Promise<number> {
    const rows: Row[] = await this.ds.query(
      `insert into call_events (call_id, at_sec, type, topic, screen, body, meta) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
      [c.id, this.atSec(c), type, extra.topic ?? null, extra.screen ?? null, body, JSON.stringify(extra.meta ?? {})],
    );
    // One line per moment of a call, so a demo can be followed from the terminal.
    const detail = [extra.topic && `topic=${extra.topic}`, extra.screen && `screen=${extra.screen}`].filter(Boolean).join(' ');
    this.log.log(`${String(c.id).slice(0, 8)} t+${this.atSec(c)}s ${type}${detail ? ` ${detail}` : ''}: ${body.replace(/\s+/g, ' ').slice(0, 140)}`);
    return Number(rows[0]!.id);
  }

  private events(callId: string): Promise<Row[]> {
    return this.ds.query('select * from call_events where call_id = $1 order by id', [callId]);
  }

  private toLike(rows: Row[]): EventLike[] {
    return rows.map((e) => ({ at_sec: e.at_sec, type: e.type, topic: e.topic, screen: e.screen, body: e.body, meta: e.meta ?? {} }));
  }

  private pendingOffer(events: Row[]): Topic | null {
    let pending: Topic | null = null;
    for (const e of events) {
      if (e.type !== 'handoff') continue;
      if (e.meta?.stage === 'offered') pending = e.meta.topic as Topic;
      else if (e.meta?.stage === 'offer_closed') pending = null;
    }
    return pending;
  }

  /** What the presenter is pointing at: the latest action, if it was a point. A page change clears it. */
  private pointerOf(events: Row[]): { id: number; label: string } | null {
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.type !== 'action') continue;
      const label = e.meta?.point;
      return typeof label === 'string' && label ? { id: Number(e.id), label } : null;
    }
    return null;
  }

  private currentScreen(events: Row[]): string {
    for (let i = events.length - 1; i >= 0; i--) if (events[i].type === 'action' && events[i].screen) return events[i].screen;
    return 'board';
  }

  private activeHandoff(callId: string): Promise<Row | undefined> {
    return this.ds
      .query(
        `select h.*, u.full_name, r.name as role_name from handoffs h
         left join users u on u.id = h.user_id left join roles r on r.id = h.role_id
         where h.call_id = $1 and h.status in ('invited','joined') order by h.invited_at desc limit 1`,
        [callId],
      )
      .then((r: Row[]) => r[0]);
  }

  private fmtSlot(d: Date, tz: string): string {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
  }

  // ---------------------------------------------------------------- prospect side

  async workspace(slug: string) {
    const rows: Row[] = await this.ds.query(
      `select e.id, e.name, e.slug,
         (select json_agg(json_build_object('id', p.id, 'name', p.name) order by p.name) from products p where p.entity_id = e.id and p.status = 'approved') as products
       from entities e where e.slug = $1`,
      [slug.toLowerCase()],
    );
    const e = rows[0];
    if (!e) throw new NotFoundException('We could not find that company');
    return { name: e.name, slug: e.slug, products: e.products ?? [] };
  }

  /**
   * The AI presenter for a meeting room. The room (video, people) belongs to the meeting; this opens the
   * demo call that lets MetaMate talk and show the product inside it. Joining the room is the prospect's
   * acceptance of the AI notice, which the join screen shows.
   */
  async startForMeeting(
    target: { workspace: string; productId: string; meetingId?: string; callId?: string | null },
    name: string,
  ) {
    if (target.callId) {
      const rows: Row[] = await this.ds.query(`${CALL_SELECT} where c.id = $1`, [target.callId]);
      const existing = rows[0];
      if (existing?.request_token) {
        await this.start(existing.request_token, true);
        return { token: existing.request_token as string };
      }
    }
    const { token } = await this.createRequest({
      workspace: target.workspace,
      productId: target.productId,
      name,
      email: `guest-${randomToken(6).toLowerCase().replace(/[^a-z0-9]/g, 'x')}@meeting.invalid`,
      mode: 'team',
    });
    await this.start(token, true);
    if (target.meetingId) {
      const call = await this.loadByToken(token);
      await this.ds.query(`update meeting_sessions set call_id = $1 where id = $2`, [call.id, target.meetingId]);
    }
    return { token };
  }

  async createRequest(dto: RequestDto) {
    const ent: Row[] = await this.ds.query('select id from entities where slug = $1', [dto.workspace]);
    if (!ent[0]) throw new NotFoundException('We could not find that company');
    const prod: Row[] = await this.ds.query(
      `select id from products where entity_id = $1 and status = 'approved' ${dto.productId ? 'and id = $2' : ''} order by created_at limit 1`,
      dto.productId ? [ent[0].id, dto.productId] : [ent[0].id],
    );
    if (!prod[0]) throw new ConflictException('This company’s demo is not ready yet. Please try again later.');

    const token = randomToken(24);
    const ttl = this.cfg.get('REQUEST_LINK_TTL_HOURS');
    const callId = await this.ds.transaction(async (m) => {
      const req: Row[] = await m.query(
        `insert into demo_requests (entity_id, product_id, prospect_name, prospect_email, prospect_company, goal, mode, token, expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8, now() + make_interval(hours => $9)) returning id`,
        [ent[0].id, prod[0].id, dto.name, dto.email, dto.company ?? null, dto.goal ?? null, dto.mode, token, ttl],
      );
      const call: Row[] = await m.query(
        `insert into calls (entity_id, request_id, product_id, prospect_name, prospect_email, prospect_company, goal, mode, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'lobby') returning id`,
        [ent[0].id, req[0]!.id, prod[0].id, dto.name, dto.email, dto.company ?? null, dto.goal ?? null, dto.mode],
      );
      return call[0]!.id as string;
    });
    await this.audit.record({ entityId: ent[0].id, actorId: null, action: 'demo.requested', targetType: 'demo_request' });
    return { token, callId, link: `${this.cfg.get('PUBLIC_APP_URL')}/demo/${token}`, productId: prod[0].id as string };
  }

  /** Real products are shown live in the window; the built-in sample uses the drawn screens. */
  private live(c: Row): { url: string; screens: { key: string; label: string }[] } | null {
    const map = (c.product_map ?? {}) as { source?: string; features?: { name: string; screen?: string }[] };
    if (map.source !== 'crawled' && map.source !== 'learned') return null;
    const screens = (map.features ?? []).filter((f) => f.screen).map((f) => ({ key: f.screen as string, label: f.name }));
    return { url: c.product_url as string, screens };
  }

  private screensOf(c: Row) {
    return screensForMap(c.product_map);
  }

  /** The recent prospect and agent turns, oldest first, for the model to continue from. */
  private historyOf(events: Row[]): ChatTurn[] {
    const turns: ChatTurn[] = events
      .filter((x) => x.type === 'prospect_said' || x.type === 'agent_said')
      .map((x) => ({ role: x.type === 'prospect_said' ? 'user' : 'assistant', text: String(x.body) }));
    return turns.slice(-this.cfg.get('AGENT_HISTORY_TURNS'));
  }

  /** A picture of the product's current screen for the call window, signed in with the saved demo login. */
  async frame(token: string, screen: string, point = ''): Promise<StreamableFile> {
    const c = await this.loadByToken(token);
    if (c.status !== 'live') throw new ConflictException('The demo is not live');
    const liveNav = this.runtime.frame(c.id);
    if (liveNav) return new StreamableFile(liveNav.buf, { type: liveNav.mime });
    if (!this.live(c) || !this.remote.canShow(c)) throw new NotFoundException('This product is not shown through a signed-in window');
    // Only screens the agent learned (or the home page) can be opened, so the link cannot be used to browse anywhere else.
    const known = new Set(this.screensOf(c).map((s) => s.key));
    const path = known.has(screen) && screen.startsWith('/') ? screen : '/';
    return new StreamableFile(await this.remote.frame(c.id, c, path, point), { type: 'image/jpeg' });
  }

  async tts(token: string, id: string): Promise<StreamableFile> {
    const c = await this.loadByToken(token);
    const audio = this.runtime.ttsAudio(c.id, id);
    if (!audio) throw new NotFoundException('No speech audio yet');
    return new StreamableFile(audio.buf, { type: audio.mime, disposition: 'inline' });
  }

  async hear(token: string, buf: Buffer, mime: string) {
    const c = await this.loadByToken(token);
    if (c.status !== 'live') throw new ConflictException('The demo is not live');
    await this.bootRuntime(c);
    const text = await this.runtime.transcribe(c.id, buf, mime);
    if (!text) return this.state(token);
    return this.message(token, text);
  }

  /** Everything the prospect screen needs. Safe to poll. */
  async state(token: string, after = 0) {
    let c = await this.loadByToken(token);
    if (c.status === 'live') {
      await this.sweep(c);
      c = await this.loadByToken(token);
    }
    const events = await this.events(c.id);
    const visible = events
      .filter((e) => Number(e.id) > after && PROSPECT_TYPES.has(e.type) && !(e.type === 'handoff' && HIDDEN_STAGES.has(e.meta?.stage)))
      .map((e) => ({
        id: Number(e.id),
        type: e.type as string,
        body: e.body as string,
        screen: (e.screen as string | null) ?? null,
        atSec: e.at_sec as number,
        who: e.type === 'teammate_said' ? ((e.meta?.name as string | undefined) ?? 'Teammate') : null,
        stage: e.type === 'handoff' ? ((e.meta?.stage as string | undefined) ?? null) : null,
      }));

    const hs: Row[] = await this.ds.query(
      `select h.*, u.full_name, r.name as role_name from handoffs h
       left join users u on u.id = h.user_id left join roles r on r.id = h.role_id
       where h.call_id = $1 and h.status in ('invited','joined','booked','completed') order by h.invited_at desc limit 1`,
      [c.id],
    );
    const h = hs[0];
    const ttl = this.cfg.get('HANDOFF_RESPONSE_SECONDS');
    const offerTopic = c.status === 'live' ? this.pendingOffer(events) : null;

    return {
      call: {
        status: c.status as 'lobby' | 'live' | 'ended',
        mode: c.mode as 'solo' | 'team',
        prospectName: c.prospect_name as string,
        goal: (c.goal as string | null) ?? null,
        startedAt: c.started_at ? new Date(c.started_at).toISOString() : null,
        endedAt: c.ended_at ? new Date(c.ended_at).toISOString() : null,
      },
      product: {
        name: c.product_name as string,
        url: this.live(c)?.url ?? null,
        remote: (!!this.live(c) && this.remote.canShow(c)) || this.runtime.snapshot(c.id).hasFrame,
      },
      agent: this.runtime.snapshot(c.id),
      entity: { name: c.entity_name as string },
      screen: this.currentScreen(events),
      pointer: this.pointerOf(events),
      screens: this.screensOf(c),
      events: visible,
      lastId: visible.length ? visible[visible.length - 1]!.id : after,
      offer: offerTopic ? { topic: offerTopic, label: TOPIC_LABELS[offerTopic] } : null,
      handoff: h
        ? {
            status: h.status as 'invited' | 'joined' | 'booked' | 'completed',
            name: (h.full_name as string | null) ?? null,
            role: (h.role_name as string | null) ?? null,
            slot: h.booked_slot ? new Date(h.booked_slot).toISOString() : null,
            secondsLeft: h.status === 'invited' ? Math.max(0, ttl - Math.floor((Date.now() - new Date(h.invited_at).getTime()) / 1000)) : null,
          }
        : null,
      recap: c.status === 'ended' ? this.recap(c, events) : null,
    };
  }

  private recap(c: Row, events: Row[]) {
    const report = buildReport(this.toLike(events));
    return {
      summary: (c.summary as string | null) ?? '',
      nextStep: (c.next_step as string | null) ?? null,
      durationSec: (c.duration_sec as number | null) ?? 0,
      rating: (c.rating as number | null) ?? null,
      covered: report.covered.map((s) => ({ key: s, label: screenLabel(s) })),
      questions: report.asked.map((a) => a.text),
      counts: report.counts,
    };
  }

  async start(token: string, accepted: boolean) {
    if (!accepted) throw new BadRequestException('Please confirm that you know you are talking with an AI assistant');
    const c = await this.loadByToken(token);
    if (c.status === 'ended') throw new ConflictException('This demo has already ended');
    if (c.status === 'lobby') {
      const upd: Row[] = await this.ds.query(
        `update calls set status = 'live', started_at = now(), ai_notice_accepted = true where id = $1 and status = 'lobby' returning started_at`,
        [c.id],
      );
      const started = returned(upd)[0];
      if (started) {
        c.started_at = started.started_at;
        const first = (c.product_map?.features ?? [])[0];
        const name = String(c.prospect_name).split(' ')[0];
        const greeting = `Hi ${name}, I’m MetaMate, an AI assistant for ${c.entity_name}. I’ll show you ${c.product_name} on screen and answer your questions. If something needs a person, I’ll bring in the right teammate.${first ? ` Let’s start with ${first.name.toLowerCase()}.` : ''}`;
        await this.add(c, 'note', 'AI notice accepted by the prospect', { meta: { consent: true } });
        await this.add(c, 'agent_said', greeting, { meta: { intent: 'greeting' } });
        await this.add(c, 'action', first ? `Opens ${first.name}` : 'Opens the product', { screen: first?.screen ?? 'board' });
        void this.bootRuntime(c)
          .then(async () => {
            await this.runtime.announce(c.id, greeting);
            if (first?.screen) await this.runtime.show(c.id, first.screen as string);
          })
          .catch((e: Error) => this.log.warn(`Live navigator: ${e.message}`));
        if (this.live(c) && this.remote.canShow(c)) this.remote.warm(c.id, c);
      }
    } else if (c.status === 'live') {
      void this.bootRuntime(c).catch((e: Error) => this.log.warn(`Live navigator: ${e.message}`));
    }
    return this.state(token);
  }

  async message(token: string, text: string) {
    let c = await this.loadByToken(token);
    if (c.status !== 'live') throw new ConflictException('The demo is not live');
    await this.sweep(c);
    c = await this.loadByToken(token);

    await this.add(c, 'prospect_said', text);
    await this.bootRuntime(c);
    const cmd = fastCommand(text);
    if (cmd === 'pause' || cmd === 'stop' || cmd === 'resume' || cmd === 'quit') {
      const out = await this.runtime.command(c.id, cmd);
      for (const r of out.replies) await this.add(c, 'agent_said', r, { meta: { intent: out.intent } });
      return this.state(token);
    }
    const events = await this.events(c.id);
    const active = await this.activeHandoff(c.id);
    if (active?.status === 'joined') return this.state(token);

    const pending = this.pendingOffer(events);
    const directTopic = handoffTopicFromText(text);
    if (
      c.mode === 'team' &&
      active?.status !== 'joined' &&
      !active &&
      directTopic &&
      wantsTeammateNow(text, !!pending)
    ) {
      if (pending) {
        await this.add(c, 'handoff', 'Offer answered', { meta: { stage: 'offer_closed', topic: pending } });
      }
      await this.beginHandoff(c, pending ?? directTopic);
      return this.state(token);
    }
    if (pending) {
      await this.add(c, 'handoff', 'Offer answered', { meta: { stage: 'offer_closed', topic: pending } });
      if (isYes(text)) {
        await this.beginHandoff(c, pending);
        return this.state(token);
      }
      if (isNo(text)) {
        await this.add(c, 'agent_said', 'No problem. I’ll keep going, and the offer stays open whenever you want it.', { meta: { intent: 'offer_declined' } });
        return this.state(token);
      }
    }

    const rules = await this.routing(c.entity_id);
    const roleNames: Partial<Record<Topic, string>> = {};
    for (const r of rules) roleNames[r.topic as Topic] = r.role_name;
    let streak = 0;
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.type === 'agent_said') {
        if (e.meta?.intent === 'unknown') streak++;
        else break;
      }
    }
    const out = await this.agent.respond({
      productName: c.product_name as string,
      history: this.historyOf(events),
      screens: screensForMap(c.product_map),
      text,
      map: c.product_map ?? {},
      currentScreen: this.currentScreen(events),
      prospectName: c.prospect_name,
      unknownStreak: streak,
      alwaysHuman: new Set(rules.filter((r) => r.always_human).map((r) => r.topic as string)),
      roleNames,
    });

    for (const ev of out.events) {
      await this.add(c, ev.type, ev.body, {
        topic: 'topic' in ev ? ev.topic ?? null : null,
        screen: 'screen' in ev ? ev.screen ?? null : null,
        meta: 'meta' in ev ? ev.meta ?? {} : {},
      });
      // A ticket the prospect asked for appears in the portal's Product Voice page.
      if (ev.type === 'note' && ev.meta?.['ticket']) {
        await this.ds.query(`insert into tickets (entity_id, title, body, source, status) values ($1,$2,$3,$4,'open')`, [
          c.entity_id,
          ev.body.slice(0, 140),
          String(ev.meta['details'] ?? '').slice(0, 2000),
          JSON.stringify({ origin: 'demo_call', callId: c.id, prospect: c.prospect_name }),
        ]);
      }
    }
    const canOffer = c.mode === 'team' && !active && !!out.offer;
    const replies = [...out.replies];
    if (out.offer && !canOffer) {
      replies.pop();
      replies.push(
        c.mode === 'solo'
          ? 'I’ve noted that for our team, and someone will follow up after the demo.'
          : 'I’ve noted that, and I’ll keep going while we wait for your teammate.',
      );
    }
    for (const r of replies) await this.add(c, 'agent_said', r, { meta: { intent: out.intent, ...(out.trace ? { trace: out.trace } : {}) } });
    const shown = out.events.find((ev) => ev.type === 'action' && ev.screen);
    // Open the page, then move the mouse to each thing the presenter points at, in the order it was said.
    const points = out.events.flatMap((ev) => (ev.type === 'action' && typeof ev.meta?.['point'] === 'string' ? [ev.meta['point'] as string] : []));
    if ((shown && 'screen' in shown && shown.screen) || points.length) {
      void (async () => {
        if (shown && 'screen' in shown && shown.screen) await this.runtime.show(c.id, shown.screen);
        for (const label of points) await this.runtime.point(c.id, label);
      })().catch((e: Error) => this.log.warn(`Show screen: ${e.message}`));
    }
    const spoken = replies.filter(Boolean).join(' ');
    if (spoken) void this.runtime.announce(c.id, spoken).catch(() => undefined);
    if (canOffer && out.offer) {
      const startNow = wantsTeammateNow(text, true) || agentPromisedImmediateInvite(spoken);
      if (startNow) {
        await this.beginHandoff(c, out.offer.topic);
      } else {
        await this.add(c, 'handoff', `Offered to bring in ${roleNames[out.offer.topic] ?? 'a teammate'}`, { topic: out.offer.topic, meta: { stage: 'offered', topic: out.offer.topic } });
      }
    }
    return this.state(token);
  }

  async end(token: string, rating?: -1 | 1, feedback?: FeedbackDto) {
    const c = await this.loadByToken(token);
    if (c.status === 'ended') return this.state(token);
    void this.remote.close(c.id);
    void this.runtime.close(c.id);
    if (c.status === 'lobby') {
      await this.ds.query(`update calls set status = 'ended', ended_at = now(), duration_sec = 0, summary = 'The prospect left before the demo started.' where id = $1`, [c.id]);
      await this.saveFeedback(c.id, feedback);
      return this.state(token);
    }
    const duration = this.atSec(c);
    const hs: Row[] = await this.ds.query(
      `select h.*, u.full_name from handoffs h left join users u on u.id = h.user_id where h.call_id = $1 order by h.invited_at desc`,
      [c.id],
    );
    for (const h of hs.filter((x) => x.status === 'invited')) {
      await this.ds.query(`update handoffs set status = 'no_answer', responded_at = now() where id = $1 and status = 'invited'`, [h.id]);
    }
    for (const h of hs.filter((x) => x.status === 'joined')) {
      await this.ds.query(`update handoffs set status = 'completed', responded_at = now() where id = $1`, [h.id]);
      await this.ds.query(`update users set availability = 'free' where id = $1 and availability = 'busy'`, [h.user_id]);
    }
    const events = await this.events(c.id);
    const report = buildReport(this.toLike(events));
    const joined = hs.find((h) => h.status === 'joined' || h.status === 'completed');
    const booked = hs.find((h) => h.status === 'booked');
    const owner = joined ?? booked;
    const nextStep = booked
      ? `Follow-up with ${booked.full_name ?? 'the team'} on ${this.fmtSlot(new Date(booked.booked_slot), c.e_tz)}`
      : joined
        ? `${joined.full_name} to follow up with ${c.prospect_name}`
        : 'Our team will follow up by email.';
    const summary = summarise(c.prospect_name, report, joined?.full_name ?? null, duration);
    await this.add(c, 'note', 'Call ended by the prospect');
    await this.ds.query(
      `update calls set status = 'ended', ended_at = now(), duration_sec = $2, summary = $3, next_step = $4, next_owner_id = $5, rating = $6 where id = $1`,
      [c.id, duration, summary, nextStep, owner?.user_id ?? null, rating ?? null],
    );
    await this.saveFeedback(c.id, feedback);
    // The Insights agent reads the finished call and saves its report, so it is ready when the team opens the call.
    this.insights.generateInBackground(c.id);
    return this.state(token);
  }

  /** Public feedback entry point: works even if the call was already ended by a first hang-up. */
  async saveFeedbackForToken(token: string, f: FeedbackDto) {
    const c = await this.loadByToken(token);
    await this.saveFeedback(c.id, f);
    return { ok: true };
  }

  /** Store post-call feedback against its session call. A repeat submission is idempotent. */
  private async saveFeedback(callId: string, f?: FeedbackDto) {
    if (!f) return;
    await this.ds.query(
      `insert into call_feedback (call_id, stars, narrative_sound, phrase_reaction, would_recommend, found_useful, comment)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (call_id) do update set
         stars = excluded.stars, narrative_sound = excluded.narrative_sound,
         phrase_reaction = excluded.phrase_reaction, would_recommend = excluded.would_recommend,
         found_useful = excluded.found_useful, comment = excluded.comment, created_at = now()`,
      [callId, f.stars, f.narrativeSound, f.phraseReaction, f.wouldRecommend ?? null, f.foundUseful ?? null, f.comment || null],
    );
  }

  // ---------------------------------------------------------------- routing and handoff

  private routing(entityId: string): Promise<Row[]> {
    return this.ds.query(
      `select rr.topic, rr.role_id, rr.backup_role_id, rr.always_human, r.name as role_name
       from routing_rules rr join roles r on r.id = rr.role_id where rr.entity_id = $1`,
      [entityId],
    );
  }

  private async candidates(entityId: string, roleIds: string[]): Promise<Candidate[]> {
    if (!roleIds.length) return [];
    const rows: Row[] = await this.ds.query(
      `select u.id, u.full_name, u.status, u.availability, u.timezone,
              to_char(u.work_start,'HH24:MI') as work_start, to_char(u.work_end,'HH24:MI') as work_end,
              u.languages, ur.role_id, ur.priority, r.can_join_calls,
              exists (
                select 1 from calendar_busy_blocks cb
                where cb.user_id = u.id and cb.starts_at <= now() and cb.ends_at > now()
              ) as calendar_busy
       from users u
       join user_roles ur on ur.user_id = u.id
       join roles r on r.id = ur.role_id
       where u.entity_id = $1 and r.id = any($2) and r.can_join_calls and 'handoff.respond' = any(r.permissions)`,
      [entityId, roleIds],
    );
    return rows.map((r) => ({
      userId: r.id,
      fullName: r.full_name,
      roleId: r.role_id,
      priority: r.priority,
      status: r.status,
      availability: r.availability === 'free' && r.calendar_busy ? 'busy' : r.availability,
      timezone: r.timezone,
      workStart: r.work_start,
      workEnd: r.work_end,
      languages: r.languages,
      canJoinCalls: r.can_join_calls,
    }));
  }

  private async buildBrief(c: Row, topic: string, events: Row[]) {
    const report = buildReport(this.toLike(events));
    const lines = events
      .filter((e) => e.type === 'prospect_said' || e.type === 'agent_said' || e.type === 'teammate_said')
      .slice(-8)
      .map((e) => ({ from: e.type === 'prospect_said' ? 'Prospect' : e.type === 'agent_said' ? 'MetaMate' : String(e.meta?.name ?? 'Teammate'), text: e.body as string }));
    return {
      prospect: { name: c.prospect_name, email: c.prospect_email, company: c.prospect_company, goal: c.goal },
      topic,
      topicLabel: TOPIC_LABELS[topic as Topic] ?? topic,
      asked: report.asked.slice(-5),
      confused: report.confused.slice(-3),
      gaps: report.gaps,
      covered: report.covered,
      recent: lines,
    };
  }

  /** Invites the best available person for a topic, or books a follow-up when nobody can join. */
  private async beginHandoff(c: Row, topic: Topic): Promise<void> {
    const rules = await this.routing(c.entity_id);
    const rule = rules.find((r) => r.topic === topic);
    const events = await this.events(c.id);
    const tried: Row[] = await this.ds.query('select user_id from handoffs where call_id = $1 and user_id is not null', [c.id]);
    const exclude = new Set<string>(tried.map((t) => t.user_id));
    const attempt = tried.length + 1;
    const roleIds = rule ? ([rule.role_id, rule.backup_role_id].filter(Boolean) as string[]) : [];
    const pre = await this.candidates(c.entity_id, roleIds);
    const checkIds = pre.filter((x) => x.status === 'active' && !exclude.has(x.userId)).map((x) => x.userId);
    await this.freeBusy.syncCandidatesIfStale(checkIds, c.entity_id);
    const all = checkIds.length ? await this.candidates(c.entity_id, roleIds) : pre;
    const now = new Date();
    const picked = rule
      ? selectCandidates({ candidates: all, roleId: rule.role_id, backupRoleId: rule.backup_role_id, exclude, now, respectWorkingHours: this.cfg.get('HANDOFF_RESPECT_WORKING_HOURS') })[0]
      : undefined;
    const brief = await this.buildBrief(c, topic, events);

    if (picked) {
      const roleName = await this.roleName(picked.roleId);
      await this.ds.query(
        `insert into handoffs (call_id, entity_id, topic, role_id, user_id, status, attempt, brief) values ($1,$2,$3,$4,$5,'invited',$6,$7)`,
        [c.id, c.entity_id, topic, picked.roleId, picked.userId, attempt, JSON.stringify(brief)],
      );
      await this.add(c, 'handoff', `Inviting ${picked.fullName} (${roleName})`, { topic, meta: { stage: 'invited', userId: picked.userId, name: picked.fullName, role: roleName } });
      await this.add(c, 'agent_said', `I’m inviting ${picked.fullName} from ${roleName} now. I’ll stay with you until they join.`, { meta: { intent: 'handoff_invited' } });
      return;
    }

    // Nobody can join right now: book the next slot with the first-priority user of the primary role right after any current/next busy block ends.
    const owner = selectFallbackOwner(all, rule?.role_id);
    const ownerBusy = owner ? await this.freeBusy.getBusy({ id: owner.userId }, now, new Date(now.getTime() + 14 * 86400000)) : [];
    const slot = nextSlot(now, owner?.timezone ?? c.e_tz, owner?.workStart ?? c.e_ws, owner?.workEnd ?? c.e_we, 0, ownerBusy);
    const roleName = owner ? await this.roleName(owner.roleId) : null;
    await this.ds.query(
      `insert into handoffs (call_id, entity_id, topic, role_id, user_id, status, attempt, brief, booked_slot) values ($1,$2,$3,$4,$5,'booked',$6,$7,$8)`,
      [c.id, c.entity_id, topic, owner?.roleId ?? rule?.role_id ?? null, owner?.userId ?? null, attempt, JSON.stringify(brief), slot],
    );
    if (owner) {
      await this.freeBusy.blockSlot(owner.userId, c.entity_id, slot);
    }
    const when = this.fmtSlot(slot, owner?.timezone ?? c.e_tz);
    await this.add(c, 'handoff', owner ? `Booked ${when} with ${owner.fullName} (${roleName})` : `Booked a follow-up for ${when}`, {
      topic,
      meta: { stage: 'booked', slot: slot.toISOString(), name: owner?.fullName ?? null },
    });
    await this.add(c, 'agent_said', owner ? `Nobody is free this minute, so I’ve booked ${when} with ${owner.fullName} from ${roleName}. You’ll get a confirmation by email. Shall we carry on?` : `I’ve booked a follow-up for ${when} and our team will confirm by email. Shall we carry on?`, { meta: { intent: 'handoff_booked' } });
  }

  private async roleName(roleId: string): Promise<string> {
    const r: Row[] = await this.ds.query('select name from roles where id = $1', [roleId]);
    return r[0]?.name ?? 'Team';
  }

  /** Moves on from invitations nobody answered in time. Safe to call from any request. */
  private async sweep(c: Row): Promise<void> {
    if (c.status !== 'live') return;
    const expiredRaw = await this.ds.query(
      `update handoffs set status = 'no_answer', responded_at = now()
       where call_id = $1 and status = 'invited' and invited_at < now() - make_interval(secs => $2) returning id, topic, user_id`,
      [c.id, this.cfg.get('HANDOFF_RESPONSE_SECONDS')],
    );
    const expired = returned(expiredRaw);
    for (const h of expired) {
      const u: Row[] = await this.ds.query('select full_name from users where id = $1', [h.user_id]);
      await this.add(c, 'handoff', `${u[0]?.full_name ?? 'Teammate'} did not answer in time`, { topic: h.topic, meta: { stage: 'no_answer', userId: h.user_id } });
      await this.add(c, 'agent_said', 'They have not answered yet. Let me try someone else.', { meta: { intent: 'handoff_retry' } });
      await this.beginHandoff(c, h.topic as Topic);
    }
  }

  // ---------------------------------------------------------------- teammate side

  private async mine(me: AuthUser, handoffId: string): Promise<{ h: Row; c: Row }> {
    const rows: Row[] = await this.ds.query('select * from handoffs where id = $1 and entity_id = $2', [handoffId, me.entityId]);
    const h = rows[0];
    if (!h || h.user_id !== me.id) throw new NotFoundException('Handoff not found');
    const c = await this.loadById(h.call_id, me.entityId);
    return { h, c };
  }

  async inbox(me: AuthUser) {
    const stale: Row[] = await this.ds.query(
      `select distinct h.call_id from handoffs h where h.user_id = $1 and h.status = 'invited'
         and h.invited_at < now() - make_interval(secs => $2)`,
      [me.id, this.cfg.get('HANDOFF_RESPONSE_SECONDS')],
    );
    for (const s of stale) await this.sweep(await this.loadById(s.call_id, me.entityId));

    const rows: Row[] = await this.ds.query(
      `select h.id, h.topic, h.status, h.invited_at, h.responded_at, h.booked_slot, h.brief,
              c.id as call_id, c.prospect_name, c.prospect_company, c.status as call_status
       from handoffs h join calls c on c.id = h.call_id
       where h.user_id = $1 and h.entity_id = $2
       order by case h.status when 'invited' then 0 when 'joined' then 1 else 2 end, h.invited_at desc limit 40`,
      [me.id, me.entityId],
    );
    const ttl = this.cfg.get('HANDOFF_RESPONSE_SECONDS');
    return rows.map((h) => ({
      id: h.id as string,
      callId: h.call_id as string,
      topic: h.topic as string,
      topicLabel: TOPIC_LABELS[h.topic as Topic] ?? h.topic,
      status: h.status as string,
      prospectName: h.prospect_name as string,
      prospectCompany: (h.prospect_company as string | null) ?? null,
      callStatus: h.call_status as string,
      invitedAt: new Date(h.invited_at).toISOString(),
      bookedSlot: h.booked_slot ? new Date(h.booked_slot).toISOString() : null,
      secondsLeft: h.status === 'invited' ? Math.max(0, ttl - Math.floor((Date.now() - new Date(h.invited_at).getTime()) / 1000)) : null,
    }));
  }

  async detail(me: AuthUser, handoffId: string, after = 0) {
    let { h, c } = await this.mine(me, handoffId);
    if (h.status === 'invited') {
      await this.sweep(c);
      ({ h, c } = await this.mine(me, handoffId));
    }
    const events = await this.events(c.id);
    const visible = events
      .filter((e) => Number(e.id) > after && PROSPECT_TYPES.has(e.type) && !(e.type === 'handoff' && HIDDEN_STAGES.has(e.meta?.stage)))
      .map((e) => ({ id: Number(e.id), type: e.type as string, body: e.body as string, screen: (e.screen as string | null) ?? null, atSec: e.at_sec as number, who: e.type === 'teammate_said' ? ((e.meta?.name as string | undefined) ?? 'Teammate') : null }));
    const ttl = this.cfg.get('HANDOFF_RESPONSE_SECONDS');
    // Once joined, the teammate gets the meeting link so they can sit in the same video room as the prospect.
    const room: Row[] =
      h.status === 'joined' && c.status === 'live'
        ? await this.ds.query(`select token_enc from meeting_sessions where call_id = $1 and status <> 'ended'`, [c.id])
        : [];
    return {
      id: h.id as string,
      status: h.status as string,
      meetingToken: room[0] ? decryptSecret(room[0].token_enc as string, this.cfg.get('SECRETS_KEY')) : null,
      topic: h.topic as string,
      topicLabel: TOPIC_LABELS[h.topic as Topic] ?? h.topic,
      secondsLeft: h.status === 'invited' ? Math.max(0, ttl - Math.floor((Date.now() - new Date(h.invited_at).getTime()) / 1000)) : null,
      callStatus: c.status as string,
      product: c.product_name as string,
      productUrl: this.live(c)?.url ?? null,
      brief: h.brief as Record<string, any>,
      screen: this.currentScreen(events),
      screens: this.screensOf(c),
      events: visible,
      lastId: visible.length ? visible[visible.length - 1]!.id : after,
      whisper: this.whisper(h.topic, h.brief),
    };
  }

  /** Private coaching for the teammate. The prospect never sees this. */
  private whisper(topic: string, brief: Record<string, any>): { tone: 'tip' | 'watch' | 'gap'; text: string }[] {
    const out: { tone: 'tip' | 'watch' | 'gap'; text: string }[] = [];
    const first = String(brief?.prospect?.name ?? 'them').split(' ')[0];
    if (brief?.prospect?.goal) out.push({ tone: 'tip', text: `${first}’s goal: “${brief.prospect.goal}”. Start there.` });
    const tips: Record<string, string[]> = {
      pricing: ['Ask team size and timeline before quoting.', 'Confirm who signs off the purchase.'],
      integrations: ['Ask which tools they use today and what must stay connected.'],
      missing_feature: ['Be honest about what is not planned. Offer a ticket and a follow-up.'],
      existing_account: ['Check their plan and renewal date before you speak.'],
      security: ['Have your security summary ready. Offer to send it after the call.'],
      custom_setup: ['Ask them to walk you through their current process in two minutes.'],
    };
    for (const t of tips[topic] ?? []) out.push({ tone: 'tip', text: t });
    for (const c of (brief?.confused ?? []) as { screen: string | null }[]) out.push({ tone: 'watch', text: `They looked unsure on ${screenLabel(c.screen ?? 'the screen')}. Offer a short recap.` });
    for (const g of (brief?.gaps ?? []) as { feature: string }[]) out.push({ tone: 'gap', text: `They asked about ${g.feature}. It is not in the product today. Say so plainly.` });
    return out;
  }

  async accept(me: AuthUser, handoffId: string) {
    const { h, c } = await this.mine(me, handoffId);
    if (c.status !== 'live') throw new ConflictException('The prospect has already left this call');
    const upd: Row[] = await this.ds.query(
      `update handoffs set status = 'joined', responded_at = now()
       where id = $1 and user_id = $2 and status = 'invited' and invited_at >= now() - make_interval(secs => $3) returning id`,
      [h.id, me.id, this.cfg.get('HANDOFF_RESPONSE_SECONDS')],
    );
    if (!returned(upd)[0]) throw new ConflictException('This invitation is no longer available');
    const role = await this.roleName(h.role_id);
    await this.ds.query(`update users set availability = 'busy' where id = $1`, [me.id]);
    await this.add(c, 'handoff', `${me.fullName} (${role}) joined the call`, { topic: h.topic, meta: { stage: 'joined', userId: me.id, name: me.fullName, role } });
    await this.add(c, 'agent_said', `${me.fullName} from ${role} has joined. I’ll hand over to them.`, { meta: { intent: 'handoff_joined' } });
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'handoff.accept', targetType: 'handoff', targetId: h.id });
    return this.detail(me, handoffId);
  }

  async decline(me: AuthUser, handoffId: string) {
    const { h, c } = await this.mine(me, handoffId);
    const upd: Row[] = await this.ds.query(`update handoffs set status = 'declined', responded_at = now() where id = $1 and user_id = $2 and status = 'invited' returning id`, [h.id, me.id]);
    if (!returned(upd)[0]) throw new ConflictException('This invitation is no longer available');
    await this.add(c, 'handoff', `${me.fullName} could not join`, { topic: h.topic, meta: { stage: 'declined', userId: me.id } });
    if (c.status === 'live') {
      await this.add(c, 'agent_said', 'They cannot join right now. Let me check with someone else.', { meta: { intent: 'handoff_retry' } });
      await this.beginHandoff(c, h.topic as Topic);
    }
    return { ok: true };
  }

  private async requireJoined(me: AuthUser, handoffId: string) {
    const r = await this.mine(me, handoffId);
    if (r.h.status !== 'joined') throw new ForbiddenException('Join the call first');
    if (r.c.status !== 'live') throw new ConflictException('The prospect has left the call');
    return r;
  }

  async say(me: AuthUser, handoffId: string, text: string) {
    const { h, c } = await this.requireJoined(me, handoffId);
    await this.add(c, 'teammate_said', text, { meta: { name: me.fullName, handoffId: h.id } });
    return this.detail(me, handoffId);
  }

  async showScreen(me: AuthUser, handoffId: string, screen: string) {
    const { c } = await this.requireJoined(me, handoffId);
    if (!this.screensOf(c).some((x) => x.key === screen)) throw new BadRequestException('Unknown screen');
    await this.add(c, 'action', `${me.fullName} opens ${screenLabel(screen)}`, { screen });
    return this.detail(me, handoffId);
  }

  async complete(me: AuthUser, handoffId: string, nextStep?: string) {
    const { h, c } = await this.requireJoined(me, handoffId);
    await this.ds.query(`update handoffs set status = 'completed' where id = $1`, [h.id]);
    await this.ds.query(`update users set availability = 'free' where id = $1 and availability = 'busy'`, [me.id]);
    await this.add(c, 'handoff', `${me.fullName} left the call`, { topic: h.topic, meta: { stage: 'completed', userId: me.id, name: me.fullName } });
    await this.add(c, 'agent_said', `${me.fullName} has left the call. I’m back with you. Anything else you would like to see?`, { meta: { intent: 'handoff_done' } });
    if (nextStep) await this.ds.query('update calls set next_step = $2, next_owner_id = $3 where id = $1', [c.id, nextStep, me.id]);
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'handoff.complete', targetType: 'handoff', targetId: h.id });
    return { ok: true };
  }
}
