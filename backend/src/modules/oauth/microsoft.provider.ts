import { BadRequestException, Injectable } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.service';
import {
  OAuthIdentity,
  OAuthProvider,
  OAuthProviderId,
  OAuthPurpose,
  OAuthTokens,
} from './oauth-provider';

/**
 * Microsoft (Teams/Outlook) is reserved for a later release. The provider slot exists so the
 * generic OAuth controller/state/token storage need no changes when it is implemented:
 * fill in the four methods below using the Microsoft identity platform endpoints
 * (https://login.microsoftonline.com/<tenant>/oauth2/v2.0/authorize and /token, Graph /me)
 * and set MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET in the environment.
 */
@Injectable()
export class MicrosoftProvider implements OAuthProvider {
  readonly id: OAuthProviderId = 'microsoft';

  enabled(_cfg: AppConfig): boolean {
    return false;
  }

  scopes(_purpose: OAuthPurpose): string {
    return 'openid profile email offline_access Calendars.ReadBasic';
  }

  authorizationUrl(_cfg: AppConfig, _state: string, _purpose: OAuthPurpose): string {
    throw new BadRequestException('Microsoft sign-in is coming soon');
  }

  async exchangeCode(_cfg: AppConfig, _code: string, _redirectUri: string): Promise<OAuthTokens> {
    throw new BadRequestException('Microsoft sign-in is coming soon');
  }

  async refresh(_cfg: AppConfig, _refreshToken: string): Promise<OAuthTokens | null> {
    return null;
  }

  async identity(_cfg: AppConfig, _accessToken: string): Promise<OAuthIdentity> {
    throw new BadRequestException('Microsoft sign-in is coming soon');
  }
}
