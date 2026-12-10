import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AuthUser } from '../../common/decorators';
import { TOPICS, TOPIC_LABELS } from '../../common/permissions';
import { AuditService } from '../audit/audit.service';

export const routingSchema = z.object({
  rules: z
    .array(
      z.object({
        topic: z.enum(TOPICS),
        roleId: z.string().uuid(),
        backupRoleId: z.string().uuid().nullable(),
        alwaysHuman: z.boolean(),
      }),
    )
    .min(1)
    .max(TOPICS.length),
});
export type RoutingDto = z.infer<typeof routingSchema>;

type Row = Record<string, any>;

@Injectable()
export class RoutingService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  async get(entityId: string) {
    const rows: Row[] = await this.ds.query(
      `select rr.topic, rr.role_id, rr.backup_role_id, rr.always_human,
              r.name as role_name, b.name as backup_name
       from routing_rules rr
       join roles r on r.id = rr.role_id
       left join roles b on b.id = rr.backup_role_id
       where rr.entity_id = $1`,
      [entityId],
    );
    const byTopic = new Map(rows.map((r) => [r.topic as string, r]));
    return TOPICS.map((topic) => {
      const r = byTopic.get(topic);
      return {
        topic,
        label: TOPIC_LABELS[topic],
        roleId: (r?.role_id as string | undefined) ?? null,
        roleName: (r?.role_name as string | undefined) ?? null,
        backupRoleId: (r?.backup_role_id as string | null | undefined) ?? null,
        backupName: (r?.backup_name as string | null | undefined) ?? null,
        alwaysHuman: (r?.always_human as boolean | undefined) ?? false,
      };
    });
  }

  async save(actor: AuthUser, dto: RoutingDto) {
    const roleIds = [...new Set(dto.rules.flatMap((r) => [r.roleId, r.backupRoleId]).filter(Boolean))] as string[];
    const found: Row[] = await this.ds.query('select id from roles where entity_id = $1 and id = any($2)', [actor.entityId, roleIds]);
    if (found.length !== roleIds.length) throw new BadRequestException('A chosen role does not belong to this company');
    if (new Set(dto.rules.map((r) => r.topic)).size !== dto.rules.length) throw new BadRequestException('Each topic can appear once');

    await this.ds.transaction(async (m) => {
      for (const r of dto.rules) {
        await m.query(
          `insert into routing_rules (entity_id, topic, role_id, backup_role_id, always_human)
           values ($1,$2,$3,$4,$5)
           on conflict (entity_id, topic) do update
           set role_id = excluded.role_id, backup_role_id = excluded.backup_role_id, always_human = excluded.always_human`,
          [actor.entityId, r.topic, r.roleId, r.backupRoleId, r.alwaysHuman],
        );
      }
    });
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'routing.update', targetType: 'routing' });
    return this.get(actor.entityId);
  }
}
