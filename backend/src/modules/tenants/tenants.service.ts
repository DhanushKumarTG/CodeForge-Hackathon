import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { z } from 'zod';
import { AuthUser } from '../../common/decorators';
import { isValidTimeZone } from '../../common/time';
import { AuditService } from '../audit/audit.service';
import { BUILTIN_ROLES, DEFAULT_ROUTES } from '../roles/builtin-roles';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const planLimits = {
  starter: { seats: 5, minutes: 100 },
  team: { seats: 20, minutes: 500 },
  business: { seats: 100, minutes: 2000 },
} as const;

export const updateEntitySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  website: z.string().trim().url().max(200).nullable().optional(),
  industry: z.string().trim().max(60).nullable().optional(),
  plan: z.enum(['starter', 'team', 'business']).optional(),
  timezone: z.string().refine(isValidTimeZone, 'Unknown time zone').optional(),
  workStart: hhmm.optional(),
  workEnd: hhmm.optional(),
  defaultLanguage: z.string().trim().min(2).max(30).optional(),
});
export type UpdateEntityDto = z.infer<typeof updateEntitySchema>;

export interface NewTenant {
  slug: string;
  name: string;
  website?: string | null;
  industry?: string | null;
  plan?: keyof typeof planLimits;
  timezone?: string;
  workStart?: string;
  workEnd?: string;
}

type Row = Record<string, any>;

@Injectable()
export class TenantsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  /**
   * Creates the company with its built-in roles and default routing, inside the caller's transaction.
   * Used by sign-up and by the seed script. Returns the new entity id and a key-to-id map of roles.
   */
  async createWithDefaults(m: EntityManager, t: NewTenant): Promise<{ entityId: string; roleIds: Record<string, string> }> {
    const plan = t.plan ?? 'team';
    const limits = planLimits[plan];
    let entityId: string;
    try {
      const rows: Row[] = await m.query(
        `insert into entities (slug, name, website, industry, plan, seats_limit, demo_minutes_limit, timezone, work_start, work_end)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [t.slug, t.name, t.website ?? null, t.industry ?? null, plan, limits.seats, limits.minutes, t.timezone ?? 'Asia/Kolkata', t.workStart ?? '09:00', t.workEnd ?? '18:00'],
      );
      entityId = rows[0]!.id;
    } catch (e: any) {
      if (e?.code === '23505') throw new ConflictException('That workspace address is already taken');
      throw e;
    }

    const roleIds: Record<string, string> = {};
    for (const r of BUILTIN_ROLES) {
      const rows: Row[] = await m.query(
        `insert into roles (entity_id, key, name, responsibility, topics, can_join_calls, permissions, is_builtin)
         values ($1,$2,$3,$4,$5,$6,$7,true) returning id`,
        [entityId, r.key, r.name, r.responsibility, r.topics, r.canJoinCalls, r.permissions],
      );
      roleIds[r.key] = rows[0]!.id;
    }
    for (const rt of DEFAULT_ROUTES) {
      await m.query(
        `insert into routing_rules (entity_id, topic, role_id, backup_role_id, always_human) values ($1,$2,$3,$4,$5)`,
        [entityId, rt.topic, roleIds[rt.role], roleIds[rt.backup], rt.alwaysHuman],
      );
    }
    return { entityId, roleIds };
  }

  async getProfile(entityId: string) {
    const rows: Row[] = await this.ds.query(
      `select id, slug, name, website, industry, plan, seats_limit, demo_minutes_limit, timezone,
              to_char(work_start, 'HH24:MI') as work_start, to_char(work_end, 'HH24:MI') as work_end,
              default_language, created_at
       from entities where id = $1`,
      [entityId],
    );
    const e = rows[0];
    if (!e) throw new NotFoundException('Company not found');

    const usage: Row[] = await this.ds.query(
      `select
         (select count(*)::int from users where entity_id = $1 and status = 'active') as seats_used,
         (select coalesce(sum(duration_sec), 0)::int / 60 from calls
            where entity_id = $1 and status = 'ended' and created_at >= date_trunc('month', now())) as minutes_used,
         (select count(*)::int from products where entity_id = $1) as products,
         (select count(*)::int from calls where entity_id = $1 and created_at >= date_trunc('month', now())) as calls_this_month`,
      [entityId],
    );
    const u = usage[0]!;
    return {
      id: e.id,
      slug: e.slug,
      name: e.name,
      website: e.website,
      industry: e.industry,
      plan: e.plan,
      timezone: e.timezone,
      workStart: e.work_start,
      workEnd: e.work_end,
      defaultLanguage: e.default_language,
      createdAt: e.created_at,
      limits: { seats: e.seats_limit, demoMinutes: e.demo_minutes_limit },
      usage: { seats: u.seats_used, demoMinutes: u.minutes_used, products: u.products, callsThisMonth: u.calls_this_month },
    };
  }

  async update(actor: AuthUser, dto: UpdateEntityDto) {
    const sets: string[] = [];
    const params: unknown[] = [];
    const add = (col: string, v: unknown) => {
      params.push(v);
      sets.push(`${col} = $${params.length}`);
    };
    if (dto.name !== undefined) add('name', dto.name);
    if (dto.website !== undefined) add('website', dto.website);
    if (dto.industry !== undefined) add('industry', dto.industry);
    if (dto.timezone !== undefined) add('timezone', dto.timezone);
    if (dto.workStart !== undefined) add('work_start', dto.workStart);
    if (dto.workEnd !== undefined) add('work_end', dto.workEnd);
    if (dto.defaultLanguage !== undefined) add('default_language', dto.defaultLanguage);
    if (dto.plan !== undefined) {
      const lim = planLimits[dto.plan];
      const used: Row[] = await this.ds.query(`select count(*)::int as n from users where entity_id = $1 and status = 'active'`, [actor.entityId]);
      if (used[0]!.n > lim.seats) throw new ConflictException(`This plan has ${lim.seats} seats and ${used[0]!.n} are in use`);
      add('plan', dto.plan);
      add('seats_limit', lim.seats);
      add('demo_minutes_limit', lim.minutes);
    }
    if (sets.length) {
      params.push(actor.entityId);
      await this.ds.query(`update entities set ${sets.join(', ')} where id = $${params.length}`, params);
      await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'entity.update', targetType: 'entity', targetId: actor.entityId });
    }
    return this.getProfile(actor.entityId);
  }
}
