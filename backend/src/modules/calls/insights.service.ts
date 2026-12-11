import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AgentService } from '../agent/agent.service';
import { Insights, generateInsights } from './insights';
import type { EventLike } from './report';

type Row = Record<string, any>;

/** The Insights agent: after a call ends it reads the whole call and saves a cited report with the call. */
@Injectable()
export class InsightsService {
  private readonly log = new Logger('Insights');
  private readonly running = new Map<string, Promise<Insights>>();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly agent: AgentService,
  ) {}

  /** The saved report, or null if none was written yet. */
  async saved(callId: string): Promise<Insights | null> {
    const rows: Row[] = await this.ds.query('select insights from calls where id = $1', [callId]);
    return (rows[0]?.insights as Insights | null | undefined) ?? null;
  }

  /** Writes (or rewrites) the report. Calls that arrive while one is being written share the same run. */
  generate(callId: string): Promise<Insights> {
    const current = this.running.get(callId);
    if (current) return current;
    const run = this.write(callId).finally(() => this.running.delete(callId));
    this.running.set(callId, run);
    return run;
  }

  /** Fire and forget, for the end of a call. A failure is logged and the report is written on first view instead. */
  generateInBackground(callId: string): void {
    void this.generate(callId).catch((e: Error) => this.log.warn(`Report for ${callId.slice(0, 8)} failed: ${e.message}`));
  }

  private async write(callId: string): Promise<Insights> {
    const rows: Row[] = await this.ds.query(
      `select c.*, p.name as product_name, e.name as entity_name, u.full_name as owner_name
       from calls c join products p on p.id = c.product_id join entities e on e.id = c.entity_id
       left join users u on u.id = c.next_owner_id where c.id = $1`,
      [callId],
    );
    const c = rows[0];
    if (!c) throw new NotFoundException('Call not found');
    const events: Row[] = await this.ds.query('select * from call_events where call_id = $1 order by id', [callId]);
    const like: EventLike[] = events.map((x) => ({ at_sec: x.at_sec, type: x.type, topic: x.topic, screen: x.screen, body: x.body, meta: x.meta ?? {} }));
    const t0 = Date.now();
    const handle = this.agent.llmHandle();
    const insights = await generateInsights(handle?.client ?? null, handle?.name ?? '', {
      prospectName: c.prospect_name,
      prospectCompany: c.prospect_company ?? null,
      goal: c.goal ?? null,
      product: c.product_name,
      entityName: c.entity_name,
      durationSec: c.duration_sec ?? 0,
      rating: c.rating ?? null,
      ownerName: c.owner_name ?? null,
      nextStep: c.next_step ?? null,
      events: like,
    });
    await this.ds.query('update calls set insights = $2, insights_at = now() where id = $1', [callId, JSON.stringify(insights)]);
    this.log.log(`Report for ${callId.slice(0, 8)} by ${insights.by}${insights.model ? ` (${insights.model})` : ''} in ${Date.now() - t0}ms: interest ${insights.interestScore.value}, ${insights.questions.length} questions, ${insights.objections.length} objections`);
    return insights;
  }
}
