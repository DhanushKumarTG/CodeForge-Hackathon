import { BadRequestException, Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AppConfig } from '../../config/app-config.service';
import { AuthUser, CurrentUser, OptionalAuth, OptionalCurrentUser, Public } from '../../common/decorators';
import { Strict } from '../../common/throttle';
import { OAuthProviderId, OAuthPurpose } from './oauth-provider';
import { OAuthService } from './oauth.service';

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
