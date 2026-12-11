import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { returned } from '../../common/db';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { AppConfig } from '../../config/app-config.service';
import { hashPassword } from '../../common/crypto';
import { AuthUser } from '../../common/decorators';
import { canGrant, Permission } from '../../common/permissions';
import { isWithinWorkingHours } from '../../common/time';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

export interface UserView {
  id: string;
  fullName: string;
  username: string;
  email: string;
  mobile: string | null;
  department: string | null;
  timezone: string;
  workStart: string;
  workEnd: string;
  languages: string[];
  status: 'active' | 'inactive';
  availability: 'free' | 'busy' | 'away';
  availabilityNote: string | null;
  workingNow: boolean;
  lastLoginAt: string | null;
  roles: { id: string; key: string; name: string }[];
}

const SELECT_USERS = `
  select u.id, u.full_name, u.username, u.email, u.mobile, u.department, u.timezone,
         to_char(u.work_start, 'HH24:MI') as work_start, to_char(u.work_end, 'HH24:MI') as work_end,
         u.languages, u.status, u.availability, u.availability_note, u.last_login_at,
         coalesce(json_agg(json_build_object('id', r.id, 'key', r.key, 'name', r.name) order by r.name)
                  filter (where r.id is not null), '[]') as roles
  from users u
  left join user_roles ur on ur.user_id = u.id
  left join roles r on r.id = ur.role_id`;

type Row = Record<string, any>;

function toView(r: Row): UserView {
  return {
    id: r.id,
    fullName: r.full_name,
    username: r.username,
    email: r.email,
    mobile: r.mobile,
    department: r.department,
    timezone: r.timezone,
    workStart: r.work_start,
    workEnd: r.work_end,
    languages: r.languages,
    status: r.status,
    availability: r.availability,
    availabilityNote: r.availability_note,
    workingNow: r.status === 'active' && isWithinWorkingHours(new Date(), r.timezone, r.work_start, r.work_end),
    lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
    roles: r.roles,
  };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: AppConfig,
    private readonly audit: AuditService,
  ) {}

  /** Current identity and permissions, read fresh on every request so changes apply at once. */
  async loadAuthUser(userId: string): Promise<AuthUser | null> {
    const rows: Row[] = await this.ds.query(
      `select u.id, u.entity_id, u.full_name, u.username, u.email,
              coalesce(array_agg(distinct r.key) filter (where r.id is not null), '{}') as role_keys,
              coalesce(array_agg(distinct p) filter (where p is not null), '{}') as permissions
       from users u
       left join user_roles ur on ur.user_id = u.id
       left join roles r on r.id = ur.role_id
       left join lateral unnest(r.permissions) as p on true
       where u.id = $1 and u.status = 'active'
       group by u.id`,
      [userId],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      entityId: r.entity_id,
      fullName: r.full_name,
      username: r.username,
      email: r.email,
      roleKeys: r.role_keys,
      permissions: r.permissions as Permission[],
    };
  }

  async list(entityId: string, f: { q?: string; role?: string; status?: string }): Promise<UserView[]> {
    const params: unknown[] = [entityId];
    let where = 'where u.entity_id = $1';
    if (f.status) {
      params.push(f.status);
      where += ` and u.status = $${params.length}`;
    }
    if (f.q) {
      params.push(`%${f.q}%`);
      where += ` and (u.full_name ilike $${params.length} or u.email ilike $${params.length} or u.username ilike $${params.length})`;
    }
    if (f.role) {
      params.push(f.role);
      where += ` and exists (select 1 from user_roles x join roles rr on rr.id = x.role_id where x.user_id = u.id and rr.key = $${params.length})`;
    }
    const rows: Row[] = await this.ds.query(`${SELECT_USERS} ${where} group by u.id order by u.full_name`, params);
    return rows.map(toView);
  }

  async get(entityId: string, id: string): Promise<UserView> {
    const rows: Row[] = await this.ds.query(`${SELECT_USERS} where u.entity_id = $1 and u.id = $2 group by u.id`, [entityId, id]);
    if (!rows[0]) throw new NotFoundException('User not found');
    return toView(rows[0]);
  }

  async create(actor: AuthUser, dto: CreateUserDto): Promise<UserView> {
    const defaults = await this.entityDefaults(actor.entityId);
    const passwordHash = await hashPassword(this.cfg.get('DEFAULT_USER_PASSWORD'));
    // People sign in with the username alone, so it has to be unique across every company.
    const taken: Row[] = await this.ds.query('select 1 from users where lower(username) = lower($1) limit 1', [dto.username]);
    if (taken.length) throw new ConflictException('That username is already taken. Choose another.');
    const id = await this.ds.transaction(async (m) => {
      await this.assertSeatAvailable(m, actor.entityId);
      const roles = await this.resolveRoles(m, actor, dto.roleKeys);
      const inserted: Row[] = await m.query(
        `insert into users (entity_id, full_name, username, email, mobile, department, timezone, work_start, work_end, languages, password_hash)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [
          actor.entityId,
          dto.fullName,
          dto.username,
          dto.email,
          dto.mobile ?? null,
          dto.department ?? null,
          dto.timezone ?? defaults.timezone,
          dto.workStart ?? defaults.work_start,
          dto.workEnd ?? defaults.work_end,
          dto.languages ?? [defaults.default_language],
          passwordHash,
        ],
      );
      const userId = inserted[0]!.id as string;
      await this.setRoles(m, userId, roles);
      return userId;
    });
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'user.create', targetType: 'user', targetId: id });
    return this.get(actor.entityId, id);
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto): Promise<UserView> {
    await this.ds.transaction(async (m) => {
      const current: Row[] = await m.query('select id, status from users where id = $1 and entity_id = $2 for update', [id, actor.entityId]);
      if (!current[0]) throw new NotFoundException('User not found');

      if (dto.status === 'active' && current[0].status !== 'active') await this.assertSeatAvailable(m, actor.entityId);

      const sets: string[] = [];
      const params: unknown[] = [];
      const add = (col: string, val: unknown) => {
        params.push(val);
        sets.push(`${col} = $${params.length}`);
      };
      if (dto.fullName !== undefined) add('full_name', dto.fullName);
      if (dto.email !== undefined) add('email', dto.email);
      if (dto.mobile !== undefined) add('mobile', dto.mobile || null);
      if (dto.department !== undefined) add('department', dto.department);
      if (dto.timezone !== undefined) add('timezone', dto.timezone);
      if (dto.workStart !== undefined) add('work_start', dto.workStart);
      if (dto.workEnd !== undefined) add('work_end', dto.workEnd);
      if (dto.languages !== undefined) add('languages', dto.languages);
      if (dto.status !== undefined) add('status', dto.status);
      if (dto.availability !== undefined) add('availability', dto.availability);
      if (dto.availabilityNote !== undefined) add('availability_note', dto.availabilityNote);

      if (sets.length) {
        params.push(id);
        await m.query(`update users set ${sets.join(', ')} where id = $${params.length}`, params);
      }
      if (dto.roleKeys) {
        const roles = await this.resolveRoles(m, actor, dto.roleKeys);
        await this.setRoles(m, id, roles);
      }
      if (dto.status === 'inactive' || dto.roleKeys) await this.assertManagerRemains(m, actor.entityId);
    });
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'user.update', targetType: 'user', targetId: id });
    return this.get(actor.entityId, id);
  }

  async resetPassword(actor: AuthUser, id: string): Promise<void> {
    const hash = await hashPassword(this.cfg.get('DEFAULT_USER_PASSWORD'));
    const res: Row[] = await this.ds.query('update users set password_hash = $1 where id = $2 and entity_id = $3 returning id', [hash, id, actor.entityId]);
    if (!returned(res)[0]) throw new NotFoundException('User not found');
    await this.audit.record({ entityId: actor.entityId, actorId: actor.id, action: 'user.reset_password', targetType: 'user', targetId: id });
  }

  async setAvailability(entityId: string, id: string, availability: string, note: string | null | undefined): Promise<UserView> {
    const res: Row[] = await this.ds.query(
      'update users set availability = $1, availability_note = $2 where id = $3 and entity_id = $4 returning id',
      [availability, note ?? null, id, entityId],
    );
    if (!returned(res)[0]) throw new NotFoundException('User not found');
    return this.get(entityId, id);
  }

  // ---- rules ---------------------------------------------------------------

  private async entityDefaults(entityId: string): Promise<Row> {
    const rows: Row[] = await this.ds.query(
      `select timezone, to_char(work_start, 'HH24:MI') as work_start, to_char(work_end, 'HH24:MI') as work_end, default_language from entities where id = $1`,
      [entityId],
    );
    return rows[0]!;
  }

  private async assertSeatAvailable(m: EntityManager, entityId: string): Promise<void> {
    const rows: Row[] = await m.query(
      `select e.seats_limit, (select count(*)::int from users u where u.entity_id = e.id and u.status = 'active') as used from entities e where e.id = $1`,
      [entityId],
    );
    const r = rows[0]!;
    if (r.used >= r.seats_limit) throw new ConflictException(`All ${r.seats_limit} seats on this plan are in use`);
  }

  /** Looks up role ids and blocks privilege escalation. */
  private async resolveRoles(m: EntityManager, actor: AuthUser, keys: string[]): Promise<Row[]> {
    const unique = [...new Set(keys)];
    const roles: Row[] = await m.query('select id, key, permissions from roles where entity_id = $1 and key = any($2)', [actor.entityId, unique]);
    if (roles.length !== unique.length) throw new BadRequestException('One of the chosen roles does not exist');
    for (const r of roles) {
      if (r.key === 'owner' && !actor.roleKeys.includes('owner')) throw new ForbiddenException('Only an Owner can assign the Owner role');
      const missing = (r.permissions as string[]).filter((p) => !canGrant(actor.permissions, p as Permission));
      if (missing.length) throw new ForbiddenException(`You cannot assign the ${r.key} role because it grants permissions you do not have`);
    }
    return roles;
  }

  private async setRoles(m: EntityManager, userId: string, roles: Row[]): Promise<void> {
    await m.query('delete from user_roles where user_id = $1', [userId]);
    for (const [i, r] of roles.entries()) {
      await m.query('insert into user_roles (user_id, role_id, priority) values ($1, $2, $3)', [userId, r.id, 100 + i]);
    }
  }

  /** There must always be someone who can manage users. */
  private async assertManagerRemains(m: EntityManager, entityId: string): Promise<void> {
    const rows: Row[] = await m.query(
      `select count(distinct u.id)::int as n from users u
       join user_roles ur on ur.user_id = u.id join roles r on r.id = ur.role_id
       where u.entity_id = $1 and u.status = 'active' and 'users.manage' = any(r.permissions)`,
      [entityId],
    );
    if (rows[0]!.n < 1) throw new ConflictException('At least one active Owner or Admin must remain');
  }
}
