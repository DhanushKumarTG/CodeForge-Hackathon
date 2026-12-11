import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AuthUser } from '../../common/decorators';
import { TOPIC_LABELS, Topic } from '../../common/permissions';
import { InsightsService } from './insights.service';
import { buildReport } from './report';

type Row = Record<string, any>;

export const listCallsSchema = z.object({
  status: z.enum(['lobby', 'live', 'ended']).optional(),
  q: z.string().trim().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});
export type ListCallsQuery = z.infer<typeof listCallsSchema>;

/** Read side of calls for the admin dashboard, call list and call report. */
@Injectable()
export class CallsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly insights: InsightsService,
  ) {}

  /** (Re)writes the Insights report for an ended call the caller is allowed to see. */
  async writeInsights(me: AuthUser, id: string) {
    const detail = await this.get(me, id);
    if (detail.call.status !== 'ended') throw new ConflictException('The report is written when the call ends');
    return this.insights.generate(id);
  }

  private scope(me: AuthUser, params: unknown[]): string {
    if (me.permissions.includes('calls.read_all')) return '';
    params.push(me.id);
    return ` and exists (select 1 from handoffs h where h.call_id = c.id and h.user_id = $${params.length})`;
  }

  async list(me: AuthUser, q: ListCallsQuery) {
    const params: unknown[] = [me.entityId];
    let where = 'c.entity_id = $1';
    if (q.status) {
      params.push(q.status);
      where += ` and c.status = $${params.length}`;
    }
    if (q.q) {
      params.push(`%${q.q.replace(/[%_]/g, '')}%`);
      where += ` and (c.prospect_name ilike $${params.length} or c.prospect_company ilike $${params.length})`;
    }
    where += this.scope(me, params);
    const total: Row[] = await this.ds.query(`select count(*)::int as n from calls c where ${where}`, params);
    params.push(q.limit, q.offset);
    const rows: Row[] = await this.ds.query(
      `select c.id, c.prospect_name, c.prospect_company, c.mode, c.status, c.started_at, c.duration_sec, c.summary,
              c.next_step, c.rating, c.is_sample, c.created_at, p.name as product_name,
              (select count(*)::int from call_events e where e.call_id = c.id and e.type = 'question') as questions,
              (select count(*)::int from call_events e where e.call_id = c.id and e.type = 'confusion') as confusions,
              (select count(*)::int from call_events e where e.call_id = c.id and e.type = 'feature_gap') as gaps,
              (select string_agg(u.full_name, ', ') from handoffs h join users u on u.id = h.user_id
                 where h.call_id = c.id and h.status in ('joined','completed')) as joined_by
       from calls c join products p on p.id = c.product_id
       where ${where} order by c.created_at desc limit $${params.length - 1} offset $${params.length}`,
      params,
    );
    return {
      total: total[0]!.n as number,
      items: rows.map((r) => ({
        id: r.id as string,
        prospectName: r.prospect_name as string,
        prospectCompany: (r.prospect_company as string | null) ?? null,
        product: r.product_name as string,
        mode: r.mode as string,
        status: r.status as string,
        startedAt: r.started_at ? new Date(r.started_at).toISOString() : null,
        createdAt: new Date(r.created_at).toISOString(),
        durationSec: (r.duration_sec as number | null) ?? null,
        summary: (r.summary as string | null) ?? null,
        nextStep: (r.next_step as string | null) ?? null,
        rating: (r.rating as number | null) ?? null,
        isSample: r.is_sample as boolean,
        questions: r.questions as number,
        confusions: r.confusions as number,
        gaps: r.gaps as number,
        joinedBy: (r.joined_by as string | null) ?? null,
      })),
    };
  }

  async stats(me: AuthUser) {
    const e = me.entityId;
    const [t]: Row[] = await this.ds.query(
      `select count(*)::int as total,
              count(*) filter (where status = 'live')::int as live,
              count(*) filter (where status = 'ended')::int as ended,
              coalesce(round(avg(duration_sec) filter (where status = 'ended' and duration_sec > 0)), 0)::int as avg_duration,
              count(*) filter (where rating = 1)::int as up,
              count(*) filter (where rating = -1)::int as down,
              count(*) filter (where exists (select 1 from handoffs h where h.call_id = calls.id and h.status in ('joined','completed')))::int as with_human
       from calls where entity_id = $1 and status <> 'lobby'`,
      [e],
    );
    const ev: Row[] = await this.ds.query(
      `select e.type, count(*)::int as n from call_events e join calls c on c.id = e.call_id
       where c.entity_id = $1 and e.type in ('question','confusion','feature_gap') group by e.type`,
      [e],
    );
    const count = (k: string) => (ev.find((x) => x.type === k)?.n as number | undefined) ?? 0;
    const days: Row[] = await this.ds.query(
      `select to_char(d, 'YYYY-MM-DD') as day, to_char(d, 'DD Mon') as label,
              (select count(*)::int from calls c where c.entity_id = $1 and c.status <> 'lobby' and c.created_at::date = d::date) as calls
       from generate_series(current_date - 13, current_date, interval '1 day') d order by d`,
      [e],
    );
    const topics: Row[] = await this.ds.query(
      `select e.topic, count(*)::int as n from call_events e join calls c on c.id = e.call_id
       where c.entity_id = $1 and e.type = 'question' and e.topic is not null group by e.topic order by n desc limit 6`,
      [e],
    );
    const rated = t!.up + t!.down;
    return {
      totalCalls: t!.total as number,
      liveNow: t!.live as number,
      endedCalls: t!.ended as number,
      avgDurationSec: t!.avg_duration as number,
      humanJoinRate: t!.ended ? Math.round((t!.with_human / t!.ended) * 100) : 0,
      satisfaction: rated ? Math.round((t!.up / rated) * 100) : null,
      questions: count('question'),
      confusions: count('confusion'),
      featureGaps: count('feature_gap'),
      callsByDay: days.map((d) => ({ day: d.day as string, label: d.label as string, calls: d.calls as number })),
      topTopics: topics.map((x) => ({ topic: x.topic as string, label: TOPIC_LABELS[x.topic as Topic] ?? (x.topic as string), count: x.n as number })),
    };
  }

  async get(me: AuthUser, id: string) {
    const params: unknown[] = [id, me.entityId];
    const scope = this.scope(me, params);
    const rows: Row[] = await this.ds.query(
      `select c.*, p.name as product_name from calls c join products p on p.id = c.product_id where c.id = $1 and c.entity_id = $2${scope}`,
      params,
    );
    const c = rows[0];
    if (!c) throw new NotFoundException('Call not found');
    const feedbackRows: Row[] = await this.ds.query('select * from call_feedback where call_id = $1', [id]);
    const f = feedbackRows[0];
    const feedback = f
      ? {
          stars: f.stars as number,
          narrativeSound: f.narrative_sound as string,
          phraseReaction: f.phrase_reaction as string,
          wouldRecommend: (f.would_recommend as boolean | null) ?? null,
          foundUseful: (f.found_useful as boolean | null) ?? null,
          comment: (f.comment as string | null) ?? null,
          createdAt: new Date(f.created_at).toISOString(),
        }
      : null;
    const events: Row[] = await this.ds.query('select * from call_events where call_id = $1 order by id', [id]);
    const handoffs: Row[] = await this.ds.query(
      `select h.id, h.topic, h.status, h.attempt, h.invited_at, h.responded_at, h.booked_slot, u.full_name, r.name as role_name
       from handoffs h left join users u on u.id = h.user_id left join roles r on r.id = h.role_id
       where h.call_id = $1 order by h.invited_at`,
      [id],
    );
    const report = buildReport(events.map((x) => ({ at_sec: x.at_sec, type: x.type, topic: x.topic, screen: x.screen, body: x.body, meta: x.meta ?? {} })));
    return {
      call: {
        id: c.id as string,
        prospectName: c.prospect_name as string,
        prospectEmail: c.prospect_email as string,
        prospectCompany: (c.prospect_company as string | null) ?? null,
        goal: (c.goal as string | null) ?? null,
        product: c.product_name as string,
        mode: c.mode as string,
        status: c.status as string,
        startedAt: c.started_at ? new Date(c.started_at).toISOString() : null,
        durationSec: (c.duration_sec as number | null) ?? null,
        summary: (c.summary as string | null) ?? null,
        nextStep: (c.next_step as string | null) ?? null,
        rating: (c.rating as number | null) ?? null,
        isSample: c.is_sample as boolean,
        feedback,
      },
      insights: (c.insights as unknown) ?? null,
      report,
      handoffs: handoffs.map((h) => ({
        id: h.id as string,
        topic: h.topic as string,
        topicLabel: TOPIC_LABELS[h.topic as Topic] ?? (h.topic as string),
        status: h.status as string,
        attempt: h.attempt as number,
        person: (h.full_name as string | null) ?? null,
        role: (h.role_name as string | null) ?? null,
        invitedAt: new Date(h.invited_at).toISOString(),
        bookedSlot: h.booked_slot ? new Date(h.booked_slot).toISOString() : null,
      })),
      transcript: events
        .filter((x) => ['agent_said', 'prospect_said', 'teammate_said', 'handoff', 'action'].includes(x.type) && !['offered', 'offer_closed'].includes(x.meta?.stage))
        .map((x) => ({ id: Number(x.id), atSec: x.at_sec as number, type: x.type as string, body: x.body as string, who: x.type === 'teammate_said' ? ((x.meta?.name as string | undefined) ?? 'Teammate') : null })),
    };
  }
}
