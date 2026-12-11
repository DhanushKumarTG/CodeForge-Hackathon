import { BadRequestException, Controller, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AppConfig } from '../../config/app-config.service';
import { AuthUser, CurrentUser, OptionalAuth, OptionalCurrentUser, Public } from '../../common/decorators';
import { Strict } from '../../common/throttle';
import { OAuthProviderId, OAuthPurpose } from './oauth-provider';
import { OAuthService } from './oauth.service';
import { FreeBusyService } from './free-busy.service';

const providerIds: OAuthProviderId[] = ['google', 'microsoft'];
const purposes: OAuthPurpose[] = ['identity', 'calendar'];

function provider(value: string): OAuthProviderId {
  if (!providerIds.includes(value as OAuthProviderId)) throw new BadRequestException('Unknown sign-in provider');
  return value as OAuthProviderId;
}
function purpose(value: string | undefined, fallback: OAuthPurpose): OAuthPurpose {
  if (!value) return fallback;
  if (!purposes.includes(value as OAuthPurpose)) throw new BadRequestException('Unknown sign-in purpose');
  return value as OAuthPurpose;
}

@Controller('oauth')
export class OAuthController {
  constructor(
    private readonly oauth: OAuthService,
    private readonly freeBusy: FreeBusyService,
    private readonly cfg: AppConfig,
  ) {}

  /** Which providers are available for sign-in and calendar connection. */
  @Public()
  @Get('providers')
  providers() {
    return { providers: this.oauth.availableProviders() };
  }

  /**
   * Start an OAuth flow. Identity flows are public (sign up / sign in); calendar flows need a
   * session. Returns the provider URL the browser should navigate to.
   */
  @Get(':provider/start')
  @OptionalAuth()
  start(
    @Param('provider') p: string,
    @Query('purpose') rawPurpose: string | undefined,
    @OptionalCurrentUser() me: AuthUser | undefined,
  ) {
    return this.oauth.start(provider(p), purpose(rawPurpose, 'identity'), me);
  }

  /** Provider redirect target. Sets the session cookie and returns the user profile. */
  @Public()
  @OptionalAuth()
  @Strict()
  @Get(':provider/callback')
  async callback(
    @Param('provider') p: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @OptionalCurrentUser() me: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (error || !code || !state) throw new BadRequestException(error ?? 'Sign-in was cancelled');
    const result = await this.oauth.callback(provider(p), code, state, me);
    this.setCookie(res, result.token);
    // The session cookie is set; send the browser back into the app, which reloads /auth/me.
    const base = this.cfg.get('OAUTH_REDIRECT_BASE_URL') ?? this.cfg.get('PUBLIC_APP_URL');
    res.redirect(`${base.replace(/\/$/, '')}/app?oauth=success`);
  }

  /** Existing connections for the signed-in user (no secrets). */
  @Get('connections')
  connections(@CurrentUser() me: AuthUser) {
    return this.oauth.connections(me);
  }

  /**
   * The signed-in user's Google Calendar availability: busy intervals and free 30-minute
   * slots inside working hours. `from`/`to` are optional ISO timestamps (default: now → +7 days).
   */
  @Get('calendar/availability')
  availability(
    @CurrentUser() me: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.freeBusy.availability(me, from, to);
  }

  /** Force a fresh free/busy fetch from Google for the signed-in user. */
  @Post('calendar/sync')
  @HttpCode(200)
  @Strict()
  async sync(@CurrentUser() me: AuthUser) {
    const now = new Date();
    const ok = await this.freeBusy.sync(me, now, new Date(now.getTime() + 7 * 86400000));
    return { synced: ok };
  }

  @Get(':provider/disconnect')
  async disconnect(
    @Param('provider') p: string,
    @Query('purpose') rawPurpose: string | undefined,
    @CurrentUser() me: AuthUser,
  ) {
    await this.oauth.disconnect(me, provider(p), purpose(rawPurpose, 'calendar'));
    return { ok: true };
  }

  private setCookie(res: Response, token: string): void {
    res.cookie(this.cfg.get('COOKIE_NAME'), token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.cfg.get('COOKIE_SECURE'),
      path: '/',
      maxAge: this.cfg.get('JWT_EXPIRES_IN_HOURS') * 3600 * 1000,
    });
  }
}
