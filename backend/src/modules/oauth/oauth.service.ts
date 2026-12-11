import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { AppConfig } from '../../config/app-config.service';
import { decryptSecret, encryptSecret, hashPassword, randomToken } from '../../common/crypto';
import { AuthUser } from '../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { AuthService } from '../auth/auth.service';
import { TenantsService } from '../tenants/tenants.service';
import { OAuthProvider, OAuthProviderId, OAuthPurpose, OAuthTokens } from './oauth-provider';

type Row = Record<string, any>;

interface StatePayload {
  provider: OAuthProviderId;
  purpose: OAuthPurpose;
  userId?: string;
  nonce: string;
  exp: number;
}

export interface OAuthStart {
  url: string;
}

export interface OAuthCallbackResult {
  token: string;
  user: AuthUser;
}

interface Identity {
  providerUserId: string;
  email: string;
  fullName: string;
  profile: Record<string, unknown>;
}

/**
 * Provider-agnostic OAuth. Providers only know how to talk to their upstream; this service owns
 * the signed state, token encryption, and what an identity means in MetaMate (a user + workspace).
 */
@Injectable()
export class OAuthService {
  private readonly providers = new Map<OAuthProviderId, OAuthProvider>();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly cfg: AppConfig,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly tenants: TenantsService,
  ) {}

  register(provider: OAuthProvider): void {
    this.providers.set(provider.id, provider);
  }

  get(provider: OAuthProviderId): OAuthProvider {
    const p = this.providers.get(provider);
    if (!p) throw new BadRequestException('Unknown sign-in provider');
    if (!p.enabled(this.cfg)) throw new BadRequestException('That sign-in provider is not configured');
    return p;
  }

  availableProviders(): { id: OAuthProviderId; enabled: boolean }[] {
    return [...this.providers.values()].map((p) => ({ id: p.id, enabled: p.enabled(this.cfg) }));
  }

  redirectUri(provider: OAuthProviderId): string {
    const base = this.cfg.get('OAUTH_REDIRECT_BASE_URL') ?? this.cfg.get('PUBLIC_APP_URL');
    return `${base.replace(/\/$/, '')}/api/oauth/${provider}/callback`;
  }

  /** Begin a login/signup or calendar-connection flow. */
  async start(providerId: OAuthProviderId, purpose: OAuthPurpose, me?: AuthUser): Promise<OAuthStart> {
    const provider = this.get(providerId);
    if (purpose === 'calendar' && !me) throw new UnauthorizedException('Please sign in first');
    const state = this.signState({
      provider: providerId,
      purpose,
      userId: me?.id,
      nonce: randomToken(8),
      exp: Date.now() + 10 * 60 * 1000,
    });
    return { url: provider.authorizationUrl(this.cfg, state, purpose) };
  }

  /**
   * Handle the provider redirect. Identity flows create/sign in a user; calendar flows link an
   * encrypted grant to the signed-in user. Both return a fresh session token for the cookie.
   */
  async callback(
    providerId: OAuthProviderId,
    code: string,
    state: string,
    me?: AuthUser,
  ): Promise<OAuthCallbackResult> {
    const payload = this.verifyState(state);
    if (payload.provider !== providerId) throw new BadRequestException('Sign-in request mismatch');
    const provider = this.get(providerId);
    const tokens = await provider.exchangeCode(this.cfg, code, this.redirectUri(providerId));
    const identity = await provider.identity(this.cfg, tokens.accessToken);

    if (payload.purpose === 'identity') {
      const user = await this.findOrCreateUser(providerId, identity, tokens);
      // Same consent already asked for calendar.freebusy, so store the calendar grant in parallel
      // with the identity. Availability then works immediately after sign-up, with no second step.
      if (tokens.scope.includes('calendar.freebusy'))
        await this.saveConnection(user, providerId, 'calendar', identity, tokens);
      await this.audit.record({
        entityId: user.entityId,
        actorId: user.id,
        action: 'auth.oauth_login',
        meta: { provider: providerId, calendarLinked: tokens.scope.includes('calendar.freebusy') },
      });
      return { token: await this.auth.issueToken(user.id, user.entityId), user };
    }

    // Calendar connection: only for a signed-in user, and the grant must match their email.
    if (!me) throw new UnauthorizedException('Please sign in first');
    if (payload.userId && payload.userId !== me.id) throw new UnauthorizedException('Sign-in request mismatch');
    if (identity.email.toLowerCase() !== me.email.toLowerCase())
      throw new BadRequestException('The provider account must match your MetaMate email');
    await this.saveConnection(me, providerId, 'calendar', identity, tokens);
    await this.audit.record({
      entityId: me.entityId,
      actorId: me.id,
      action: 'oauth.calendar_connected',
      meta: { provider: providerId },
    });
    return { token: await this.auth.issueToken(me.id, me.entityId), user: me };
  }

  /** Connections visible to a user. Access tokens are never returned. */
  async connections(user: AuthUser) {
    const rows: Row[] = await this.ds.query(
      `select provider, purpose, email, scope, profile_json, token_expires_at, last_error, created_at
       from oauth_connections where user_id = $1 and entity_id = $2 order by created_at`,
      [user.id, user.entityId],
    );
    return rows.map((r) => ({
      provider: r.provider as string,
      purpose: r.purpose as string,
      email: r.email as string,
      scope: r.scope as string,
      profile: (r.profile_json ?? {}) as Record<string, unknown>,
      expiresAt: r.token_expires_at ? new Date(r.token_expires_at).toISOString() : null,
      error: (r.last_error as string | null) ?? null,
      connectedAt: new Date(r.created_at).toISOString(),
    }));
  }

  async disconnect(user: AuthUser, providerId: OAuthProviderId, purpose: OAuthPurpose): Promise<void> {
    await this.ds.query(
      'delete from oauth_connections where user_id = $1 and entity_id = $2 and provider = $3 and purpose = $4',
      [user.id, user.entityId, providerId, purpose],
    );
    if (purpose === 'calendar') {
      await this.ds.query(
        'delete from calendar_busy_blocks where user_id = $1 and entity_id = $2 and provider = $3',
        [user.id, user.entityId, providerId],
      );
    }
    await this.audit.record({
      entityId: user.entityId,
      actorId: user.id,
      action: 'oauth.disconnected',
      meta: { provider: providerId, purpose },
    });
  }

  /** Decrypted access token for internal use (calendar free/busy). Refreshes when expired. */
  async getAccessToken(
    user: Pick<AuthUser, 'id'>,
    providerId: OAuthProviderId,
    purpose: OAuthPurpose,
  ): Promise<string | null> {
    const rows: Row[] = await this.ds.query(
      'select * from oauth_connections where user_id = $1 and provider = $2 and purpose = $3',
      [user.id, providerId, purpose],
    );
    const conn = rows[0];
    if (!conn) return null;
    const key = this.cfg.get('SECRETS_KEY');
    if (conn.token_expires_at && new Date(conn.token_expires_at).getTime() < Date.now() + 60_000) {
      const refresh = conn.refresh_token_enc ? decryptSecret(conn.refresh_token_enc, key) : null;
      if (!refresh) return null;
      const rotated = await this.get(providerId).refresh(this.cfg, refresh);
      if (!rotated) {
        await this.ds.query('update oauth_connections set last_error = $1 where id = $2', [
          'Token refresh failed',
          conn.id,
        ]);
        return null;
      }
      await this.ds.query(
        `update oauth_connections set access_token_enc = $1, refresh_token_enc = $2,
           token_expires_at = $3, last_error = null, updated_at = now() where id = $4`,
        [
          encryptSecret(rotated.accessToken, key),
          rotated.refreshToken ? encryptSecret(rotated.refreshToken, key) : conn.refresh_token_enc,
          rotated.expiresIn ? new Date(Date.now() + rotated.expiresIn * 1000) : null,
          conn.id,
        ],
      );
      return rotated.accessToken;
    }
    return decryptSecret(conn.access_token_enc, key);
  }

  // ---------------------------------------------------------------- internals

  private async findOrCreateUser(
    providerId: OAuthProviderId,
    identity: Identity,
    tokens: OAuthTokens,
  ): Promise<AuthUser> {
    const existing: Row[] = await this.ds.query(
      `select u.id, u.entity_id, u.status from oauth_connections c
       join users u on u.id = c.user_id
       where c.provider = $1 and c.provider_user_id = $2 and c.purpose = 'identity' limit 1`,
      [providerId, identity.providerUserId],
    );
    if (existing.length) {
      const row = existing[0]!;
      if (row.status !== 'active') throw new UnauthorizedException('This account is not active');
      await this.ds.query('update users set last_login_at = now() where id = $1', [row.id]);
      const user = await this.users.loadAuthUser(row.id);
      if (!user) throw new UnauthorizedException('This account is not active');
      await this.saveConnection(user, providerId, 'identity', identity, tokens);
      return user;
    }

    // No linked identity: create a workspace + user the same way password signup does.
    const byEmail: Row[] = await this.ds.query(
      'select id, entity_id from users where lower(email) = lower($1) limit 1',
      [identity.email],
    );
    const taken: Row[] = await this.ds.query(
      'select 1 from users where lower(username) = lower($1) limit 1',
      [identity.email],
    );
    if (byEmail.length) {
      // An existing MetaMate user signs in with Google if their email matches: link the identity.
      const user = await this.users.loadAuthUser(byEmail[0]!.id);
      if (!user) throw new UnauthorizedException('This account is not active');
      await this.saveConnection(user, providerId, 'identity', identity, tokens);
      await this.ds.query('update users set last_login_at = now() where id = $1', [user.id]);
      await this.audit.record({ entityId: user.entityId, actorId: user.id, action: 'auth.oauth_linked', meta: { provider: providerId } });
      return user;
    }

    const userId = await this.ds.transaction(async (m) => {
      const slug = await this.uniqueSlug(identity.email, m);
      const created = await this.tenants.createWithDefaults(m, {
        slug,
        name: `${identity.fullName}'s workspace`,
        plan: 'team',
      });
      // OAuth users get a strong random password so password login is impossible in practice.
      const hash = await hashPassword(randomToken(32));
      const username = identity.email.slice(0, 60);
      const rows: Row[] = await m.query(
        `insert into users (entity_id, full_name, username, email, password_hash)
         values ($1,$2,$3,$4,$5) returning id`,
        [created.entityId, identity.fullName, username, identity.email, hash],
      );
      await m.query('insert into user_roles (user_id, role_id, priority) values ($1,$2,100)', [
        rows[0]!.id,
        created.roleIds['owner'],
      ]);
      return rows[0]!.id as string;
    });
    const user = await this.users.loadAuthUser(userId);
    if (!user) throw new ConflictException('Sign-up did not complete');
    await this.saveConnection(user, providerId, 'identity', identity, tokens);
    await this.audit.record({
      entityId: user.entityId,
      actorId: user.id,
      action: 'entity.oauth_signup',
      meta: { provider: providerId },
    });
    return user;
  }

  private async uniqueSlug(email: string, m: EntityManager): Promise<string> {
    const base = email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'workspace';
    for (let i = 0; i < 20; i++) {
      const slug = i === 0 ? base : `${base}${i}`;
      const taken: Row[] = await m.query('select 1 from entities where slug = $1', [slug]);
      if (!taken.length) return slug;
    }
    return `${base}-${randomBytes(3).toString('hex')}`;
  }

  private async saveConnection(
    user: AuthUser,
    providerId: OAuthProviderId,
    purpose: OAuthPurpose,
    identity: Identity,
    tokens: OAuthTokens,
  ): Promise<void> {
    const key = this.cfg.get('SECRETS_KEY');
    const expires = tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000) : null;
    await this.ds.query(
      `insert into oauth_connections
         (user_id, entity_id, provider, purpose, provider_user_id, email, access_token_enc,
          refresh_token_enc, token_expires_at, scope, profile_json, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
       on conflict (user_id, provider, purpose) do update set
         provider_user_id = excluded.provider_user_id, email = excluded.email,
         access_token_enc = excluded.access_token_enc,
         refresh_token_enc = coalesce(excluded.refresh_token_enc, oauth_connections.refresh_token_enc),
         token_expires_at = excluded.token_expires_at, scope = excluded.scope,
         profile_json = excluded.profile_json,
         last_error = null, updated_at = now()`,
      [
        user.id,
        user.entityId,
        providerId,
        purpose,
        identity.providerUserId,
        identity.email,
        encryptSecret(tokens.accessToken, key),
        tokens.refreshToken ? encryptSecret(tokens.refreshToken, key) : null,
        expires,
        tokens.scope,
        JSON.stringify(identity.profile ?? {}),
      ],
    );
  }

  private signState(payload: StatePayload): string {
    const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.cfg.get('JWT_SECRET')).update(data).digest('base64url');
    return `${data}.${sig}`;
  }

  private verifyState(state: string): StatePayload {
    const [data, sig] = state.split('.');
    if (!data || !sig) throw new BadRequestException('Invalid sign-in request');
    const expected = createHmac('sha256', this.cfg.get('JWT_SECRET')).update(data).digest('base64url');
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
      throw new BadRequestException('Invalid sign-in request');
    let payload: StatePayload;
    try {
      payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as StatePayload;
    } catch {
      throw new BadRequestException('Invalid sign-in request');
    }
    if (!payload.exp || payload.exp < Date.now()) throw new BadRequestException('Sign-in request expired');
    return payload;
  }
}
