import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AuthUser } from '../../common/decorators';
import { canGrant, PERMISSIONS, Permission, TOPICS } from '../../common/permissions';
import { AuditService } from '../audit/audit.service';

export const roleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  responsibility: z.string().trim().max(300).default(''),
  topics: z.array(z.enum(TOPICS)).default([]),
  canJoinCalls: z.boolean().default(false),
  permissions: z.array(z.enum(PERMISSIONS)).default([]),
});
export type RoleDto = z.infer<typeof roleSchema>;

type Row = Record<string, any>;

const toView = (r: Row) => ({
  id: r.id,
  key: r.key,
  name: r.name,
  responsibility: r.responsibility,
  topics: r.topics as string[],
  canJoinCalls: r.can_join_calls as boolean,
  permissions: r.permissions as string[],
  isBuiltin: r.is_builtin as boolean,
  userCount: Number(r.user_count ?? 0),
});

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);

@Injectable()
export class RolesService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(entityId: string) {
    const rows: Row[] = await this.ds.query(
      `select r.*, (select count(*) from user_roles ur join users u on u.id = ur.user_id
                    where ur.role_id = r.id and u.status = 'active') as user_count
       from roles r where r.entity_id = $1
       order by case r.key when 'owner' then 0 when 'admin' then 1 else 2 end, r.name`,
      [entityId],
    );
    return rows.map(toView);
  }

  async create(actor: AuthUser, dto: RoleDto) {
    this.assertCanGrant(actor, dto.permissions);
    const key = slug(dto.name);
    if (key.length < 2) throw new BadRequestException('Give the role a name with letters in it');
    const rows: Row[] = await this.ds.query(
      `insert into roles (entity_id, key, name, responsibility, topics, can_join_calls, permissions, is_builtin)
       values ($1,$2,$3,$4,$5,$6,$7,false) returning id`,
      [actor.entityId, key, dto.name, dto.responsibility, dto.topics, dto.canJoinCalls, dto.permissions],
    ).catch((e) => {
      if (e?.code === '23505') throw new ConflictException('A role with that name already exists');
      throw e;
    });
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'role.create', targetType: 'role', targetId: rows[0]!.id });
    return this.get(actor.entityId, rows[0]!.id);
  }

  async update(actor: AuthUser, id: string, dto: RoleDto) {
    const current = await this.getRow(actor.entityId, id);
    if (current.key === 'owner') throw new ForbiddenException('The Owner role cannot be changed');
    this.assertCanGrant(actor, dto.permissions);
    // A role that currently manages users must keep doing so while it is still in use.
    if ((current.permissions as string[]).includes('users.manage') && !dto.permissions.includes('users.manage')) {
      const n: Row[] = await this.ds.query(
        `select count(*)::int as n from user_roles ur join users u on u.id = ur.user_id
         where ur.role_id = $1 and u.status = 'active'`,
        [id],
      );
      if (n[0]!.n > 0) throw new ConflictException('This role still has people who manage users. Move them first.');
    }
    await this.ds.query(
      `update roles set name = $1, responsibility = $2, topics = $3, can_join_calls = $4, permissions = $5
       where id = $6 and entity_id = $7`,
      [dto.name, dto.responsibility, dto.topics, dto.canJoinCalls, dto.permissions, id, actor.entityId],
    );
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'role.update', targetType: 'role', targetId: id });
    return this.get(actor.entityId, id);
  }

  async remove(actor: AuthUser, id: string) {
    const current = await this.getRow(actor.entityId, id);
    if (current.is_builtin) throw new ForbiddenException('Built-in roles cannot be deleted');
    const used: Row[] = await this.ds.query('select count(*)::int as n from user_roles where role_id = $1', [id]);
    if (used[0]!.n > 0) throw new ConflictException('Remove this role from its users first');
    await this.ds.query('delete from roles where id = $1 and entity_id = $2', [id, actor.entityId]);
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'role.delete', targetType: 'role', targetId: id });
  }

  async get(entityId: string, id: string) {
    const list = await this.list(entityId);
    const found = list.find((r) => r.id === id);
    if (!found) throw new NotFoundException('Role not found');
    return found;
  }

  private async getRow(entityId: string, id: string): Promise<Row> {
    const rows: Row[] = await this.ds.query('select * from roles where id = $1 and entity_id = $2', [id, entityId]);
    if (!rows[0]) throw new NotFoundException('Role not found');
    return rows[0];
  }

  /** Nobody can hand out a permission they do not hold themselves. */
  private assertCanGrant(actor: AuthUser, perms: string[]): void {
    const missing = perms.filter((p) => !canGrant(actor.permissions, p as Permission));
    if (missing.length) throw new ForbiddenException(`You cannot grant permissions you do not have: ${missing.join(', ')}`);
  }
}
