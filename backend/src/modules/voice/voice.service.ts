import { Injectable, NotFoundException } from '@nestjs/common';
import { returned } from '../../common/db';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AuthUser } from '../../common/decorators';
import { TOPIC_LABELS, Topic } from '../../common/permissions';
import { screenLabel } from '../calls/report';
import { AuditService } from '../audit/audit.service';

type Row = Record<string, any>;

export const ticketSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().max(2000).default(''),
  feature: z.string().trim().max(80).optional(),
});
export type TicketDto = z.infer<typeof ticketSchema>;
export const ticketStatusSchema = z.object({ status: z.enum(['draft', 'open', 'closed']) });

/** Product Voice: what prospects asked for and where they got lost, across every call. */
@Injectable()
export class VoiceService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  async insights(me: AuthUser) {
    const e = me.entityId;
    const gaps: Row[] = await this.ds.query(
      `select ev.meta->>'feature' as feature, count(*)::int as asks, count(distinct ev.call_id)::int as calls,
              max(ev.created_at) as last_asked,
              (array_agg(c.prospect_name order by ev.created_at desc))[1:3] as prospects
       from call_events ev join calls c on c.id = ev.call_id
       where c.entity_id = $1 and ev.type = 'feature_gap' group by 1 order by asks desc, last_asked desc limit 12`,
      [e],
    );
    const confusing: Row[] = await this.ds.query(
      `select ev.screen, count(*)::int as n from call_events ev join calls c on c.id = ev.call_id
       where c.entity_id = $1 and ev.type = 'confusion' and ev.screen is not null group by 1 order by n desc`,
      [e],
    );
    const topics: Row[] = await this.ds.query(
      `select ev.topic, count(*)::int as n from call_events ev join calls c on c.id = ev.call_id
       where c.entity_id = $1 and ev.type = 'question' and ev.topic is not null group by 1 order by n desc`,
      [e],
    );
    const recent: Row[] = await this.ds.query(
      `select ev.id, ev.body, ev.topic, ev.created_at, c.prospect_name, c.prospect_company
       from call_events ev join calls c on c.id = ev.call_id
       where c.entity_id = $1 and ev.type = 'question' order by ev.created_at desc limit 12`,
      [e],
    );
    const maxConf = Math.max(1, ...confusing.map((x) => x.n as number));
    return {
      gaps: gaps.map((g) => ({
        feature: g.feature as string,
        asks: g.asks as number,
        calls: g.calls as number,
        lastAsked: new Date(g.last_asked).toISOString(),
        prospects: (g.prospects as string[]) ?? [],
      })),
      confusing: confusing.map((c) => ({ screen: c.screen as string, label: screenLabel(c.screen), count: c.n as number, share: Math.round(((c.n as number) / maxConf) * 100) })),
      topics: topics.map((t) => ({ topic: t.topic as string, label: TOPIC_LABELS[t.topic as Topic] ?? (t.topic as string), count: t.n as number })),
      recent: recent.map((r) => ({
        id: Number(r.id),
        text: r.body as string,
        topic: (r.topic as string | null) ?? null,
        at: new Date(r.created_at).toISOString(),
        prospect: r.prospect_name as string,
        company: (r.prospect_company as string | null) ?? null,
      })),
    };
  }

  async tickets(me: AuthUser) {
    const rows: Row[] = await this.ds.query(
      `select t.id, t.title, t.body, t.source, t.status, t.created_at, u.full_name as author
       from tickets t left join users u on u.id = t.created_by where t.entity_id = $1 order by t.created_at desc limit 100`,
      [me.entityId],
    );
    return rows.map((t) => ({
      id: t.id as string,
      title: t.title as string,
      body: t.body as string,
      source: t.source as Record<string, unknown>,
      status: t.status as 'draft' | 'open' | 'closed',
      author: (t.author as string | null) ?? null,
      createdAt: new Date(t.created_at).toISOString(),
    }));
  }

  async createTicket(me: AuthUser, dto: TicketDto) {
    let source: Record<string, unknown> = {};
    if (dto.feature) {
      const s: Row[] = await this.ds.query(
        `select count(*)::int as asks, count(distinct ev.call_id)::int as calls from call_events ev join calls c on c.id = ev.call_id
         where c.entity_id = $1 and ev.type = 'feature_gap' and ev.meta->>'feature' = $2`,
        [me.entityId, dto.feature],
      );
      source = { origin: 'product_voice', feature: dto.feature, asks: s[0]?.asks ?? 0, calls: s[0]?.calls ?? 0 };
    }
    const rows: Row[] = await this.ds.query(
      `insert into tickets (entity_id, title, body, source, status, created_by) values ($1,$2,$3,$4,'draft',$5) returning id`,
      [me.entityId, dto.title, dto.body, JSON.stringify(source), me.id],
    );
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'ticket.create', targetType: 'ticket', targetId: rows[0]!.id });
    return (await this.tickets(me)).find((t) => t.id === rows[0]!.id);
  }

  async setTicketStatus(me: AuthUser, id: string, status: 'draft' | 'open' | 'closed') {
    const r: Row[] = await this.ds.query('update tickets set status = $3 where id = $1 and entity_id = $2 returning id', [id, me.entityId, status]);
    if (!returned(r)[0]) throw new NotFoundException('Ticket not found');
    await this.audit.record({ entityId: me.entityId, actorId: me.id, action: 'ticket.status', targetType: 'ticket', targetId: id, meta: { status } });
    return (await this.tickets(me)).find((t) => t.id === id);
  }
}
