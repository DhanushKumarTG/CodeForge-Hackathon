import { BadRequestException, Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.service';
import {
  OAuthIdentity,
  OAuthProvider,
  OAuthProviderId,
  OAuthPurpose,
  OAuthTokens,
  TokenResponse,
} from './oauth-provider';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const PROFILE_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

// A single consent covers both sign-in and calendar availability: the identity flow also asks
// for free/busy so the calendar grant can be stored in parallel with the new account, with no
// second consent screen. Writing events would need 'calendar.events' and separate consent.
const BASE_SCOPES = 'openid email profile';
const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.freebusy';
const SCOPES: Record<OAuthPurpose, string> = {
  identity: `${BASE_SCOPES} ${CALENDAR_SCOPE}`,
  calendar: `${BASE_SCOPES} ${CALENDAR_SCOPE}`,
};

@Injectable()
export class GoogleProvider implements OAuthProvider {
  readonly id: OAuthProviderId = 'google';

  enabled(cfg: AppConfig): boolean {
    return !!cfg.get('GOOGLE_CLIENT_ID') && !!cfg.get('GOOGLE_CLIENT_SECRET');
  }

  scopes(purpose: OAuthPurpose): string {
    return SCOPES[purpose];
  }

  authorizationUrl(cfg: AppConfig, state: string, purpose: OAuthPurpose): string {
    if (!this.enabled(cfg)) throw new BadRequestException('Google sign-in is not configured');
    const url = new URL(AUTH_URL);
    url.searchParams.set('client_id', cfg.get('GOOGLE_CLIENT_ID'));
    url.searchParams.set('redirect_uri', this.redirectUri(cfg));
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', this.scopes(purpose));
    url.searchParams.set('state', state);
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('include_granted_scopes', 'true');
    return url.toString();
  }

  async exchangeCode(cfg: AppConfig, code: string, redirectUri: string): Promise<OAuthTokens> {
    const body = new URLSearchParams({
      code,
      client_id: cfg.get('GOOGLE_CLIENT_ID'),
      client_secret: cfg.get('GOOGLE_CLIENT_SECRET'),
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new BadRequestException('Could not complete Google sign-in');
    return tokens(await res.json() as TokenResponse);
  }

  async refresh(cfg: AppConfig, refreshToken: string): Promise<OAuthTokens | null> {
    const body = new URLSearchParams({
      client_id: cfg.get('GOOGLE_CLIENT_ID'),
      client_secret: cfg.get('GOOGLE_CLIENT_SECRET'),
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    // Google may omit refresh_token on refresh; keep the old one.
    return tokens(await res.json() as TokenResponse);
  }

  async identity(cfg: AppConfig, accessToken: string): Promise<OAuthIdentity> {
    const res = await fetch(PROFILE_URL, {
      headers: { authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new BadRequestException('Could not read your Google profile');
    const p = await res.json() as {
      sub?: string;
      email?: string;
      name?: string;
      given_name?: string;
      family_name?: string;
      picture?: string;
      locale?: string;
      email_verified?: boolean;
    };
    if (!p.sub || !p.email || p.email_verified === false)
      throw new BadRequestException('Google did not return a verified identity');
    return {
      providerUserId: p.sub,
      email: p.email.toLowerCase(),
      fullName: p.name || `${p.given_name ?? ''} ${p.family_name ?? ''}`.trim() || p.email.split('@')[0] || 'User',
      profile: {
        picture: p.picture ?? null,
        locale: p.locale ?? null,
        givenName: p.given_name ?? null,
        familyName: p.family_name ?? null,
        emailVerified: p.email_verified ?? null,
      },
    };
  }

  /** Redirect URI registered with Google. Defaults to the app origin + the callback path. */
  private redirectUri(cfg: AppConfig): string {
    const base = cfg.get('OAUTH_REDIRECT_BASE_URL') ?? cfg.get('PUBLIC_APP_URL');
    return `${base.replace(/\/$/, '')}/api/oauth/${this.id}/callback`;
  }
}

function tokens(t: TokenResponse): OAuthTokens {
  if (!t.access_token) throw new BadRequestException('Provider did not return an access token');
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? null,
    expiresIn: typeof t.expires_in === 'number' ? t.expires_in : null,
    scope: t.scope ?? '',
  };
}
