import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AppConfig } from '../../config/app-config.service';
import { hashPassword, verifyPassword } from '../../common/crypto';
import { AuthUser } from '../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { TenantsService, planLimits } from '../tenants/tenants.service';
import { UsersService } from '../users/users.service';

export const loginSchema = z.object({
  // Optional: the company is found from the username. Older clients may still send it.
  workspace: z.string().trim().toLowerCase().max(40).optional(),
  username: z.string().trim().min(3).max(60),
  password: z.string().min(1).max(200),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
  entity: z.object({
    name: z.string().trim().min(2).max(80),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9 ,-]{1,38}[a-z0-9]$/, 'Use 3 to 40 lowercase letters, numbers, spaces, commas or dashes'),
    website: z.string().trim().url().max(200).optional().or(z.literal('').transform(() => undefined)),
    industry: z.string().trim().max(60).optional(),
    plan: z.enum(['starter', 'team', 'business']).default('team'),
  }),
  admin: z.object({
    fullName: z.string().trim().min(2).max(80),
    username: z.string().trim().regex(/^[a-zA-Z0-9._@+-]{3,60}$/, '3 to 60 letters, numbers, dots, dashes, underscores or @'),
    email: z.string().trim().toLowerCase().email().max(120),
    mobile: z
      .string()
      .trim()
      .regex(/^\+[1-9]\d{7,14}$/, 'Start with the country code, for example +919800011111')
      .optional()
      .or(z.literal('').transform(() => undefined)),
    password: z.string().min(8).max(200),
  }),
});
export type SignupDto = z.infer<typeof signupSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
});
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

type Row = Record<string, any>;

// Used to spend the same time on unknown users, so response time does not reveal which usernames exist.
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

@Injectable()
export class AuthService {
  constructor(
    private readonly jwt: JwtService,
    private readonly cfg: AppConfig,
    private readonly users: UsersService,
    private readonly tenants: TenantsService,
    private readonly audit: AuditService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  async login(dto: LoginDto): Promise<{ token: string; user: AuthUser }> {
    const workspace = dto.workspace || null;
    const rows: Row[] = await this.ds.query(
      `select u.id, u.entity_id, u.password_hash, u.status
       from users u join entities e on e.id = u.entity_id
       where lower(u.username) = lower($1) and ($2::text is null or e.slug = $2)
       limit 5`,
      [dto.username, workspace],
    );
    // Usernames are unique across companies, so this is normally one row. Older data may have a clash:
    // then only the account whose password matches can sign in, and a tie is refused.
    let row: Row | undefined;
    let ok = false;
    if (rows.length === 0) {
      await verifyPassword(dto.password, DUMMY_HASH);
    } else {
      const matches: Row[] = [];
      for (const r of rows) if (await verifyPassword(dto.password, r.password_hash)) matches.push(r);
      row = matches.length === 1 ? matches[0] : rows[0];
      ok = matches.length === 1;
    }
    if (!row || !ok || row.status !== 'active') {
      if (row) await this.audit.record({ entityId: row.entity_id, actorId: row.id, action: 'auth.login_failed' });
      throw new UnauthorizedException('Username or password is not right');
    }
    await this.ds.query('update users set last_login_at = now() where id = $1', [row.id]);
    const user = await this.users.loadAuthUser(row.id);
    if (!user) throw new UnauthorizedException('This account is not active');
    await this.audit.record({ entityId: user.entityId, actorId: user.id, action: 'auth.login' });
    return { token: await this.sign(user.id, user.entityId), user };
  }

  async signup(dto: SignupDto): Promise<{ token: string; user: AuthUser }> {
    const hash = await hashPassword(dto.admin.password);
    const taken: Row[] = await this.ds.query('select 1 from users where lower(username) = lower($1) limit 1', [dto.admin.username]);
    if (taken.length) throw new ConflictException('That username is already taken. Choose another.');
    const userId = await this.ds.transaction(async (m) => {
      const { entityId, roleIds } = await this.tenants.createWithDefaults(m, {
        slug: dto.entity.slug,
        name: dto.entity.name,
        website: dto.entity.website ?? null,
        industry: dto.entity.industry ?? null,
        plan: dto.entity.plan,
      });
      const rows: Row[] = await m.query(
        `insert into users (entity_id, full_name, username, email, mobile, password_hash) values ($1,$2,$3,$4,$5,$6) returning id`,
        [entityId, dto.admin.fullName, dto.admin.username, dto.admin.email, dto.admin.mobile ?? null, hash],
      );
      await m.query('insert into user_roles (user_id, role_id, priority) values ($1,$2,100)', [rows[0]!.id, roleIds['owner']]);
      return rows[0]!.id as string;
    });
    const user = await this.users.loadAuthUser(userId);
    if (!user) throw new ConflictException('Sign-up did not complete');
    await this.audit.record({ entityId: user.entityId, actorId: user.id, action: 'entity.signup', meta: { plan: dto.entity.plan, seats: planLimits[dto.entity.plan].seats } });
    return { token: await this.sign(user.id, user.entityId), user };
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto): Promise<void> {
    const rows: Row[] = await this.ds.query('select password_hash from users where id = $1', [user.id]);
    if (!rows[0] || !(await verifyPassword(dto.currentPassword, rows[0].password_hash))) {
      throw new UnauthorizedException('Your current password is not right');
    }
    if (dto.newPassword === dto.currentPassword) throw new ConflictException('Choose a different password');
    await this.ds.query('update users set password_hash = $1 where id = $2', [await hashPassword(dto.newPassword), user.id]);
    await this.audit.record({ entityId: user.entityId, actorId: user.id, action: 'auth.change_password' });
  }

  async profile(user: AuthUser) {
    const rows: Row[] = await this.ds.query(
      `select e.name as entity_name, e.slug, e.plan, e.timezone, u.mobile, u.department, u.availability, u.availability_note
       from users u join entities e on e.id = u.entity_id where u.id = $1`,
      [user.id],
    );
    const r = rows[0]!;
    return {
      id: user.id,
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      mobile: r.mobile,
      department: r.department,
      availability: r.availability,
      availabilityNote: r.availability_note,
      roleKeys: user.roleKeys,
      permissions: user.permissions,
      entity: { id: user.entityId, name: r.entity_name, slug: r.slug, plan: r.plan, timezone: r.timezone },
    };
  }

  verify(token: string): Promise<{ sub: string; eid: string }> {
    return this.jwt.verifyAsync(token, { secret: this.cfg.get('JWT_SECRET'), algorithms: ['HS256'] });
  }

  /** Issue a session token for an externally authenticated user (used by the OAuth callback). */
  issueToken(userId: string, entityId: string): Promise<string> {
    return this.sign(userId, entityId);
  }

  private sign(userId: string, entityId: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, eid: entityId },
      { secret: this.cfg.get('JWT_SECRET'), algorithm: 'HS256', expiresIn: `${this.cfg.get('JWT_EXPIRES_IN_HOURS')}h` },
    );
  }
}
