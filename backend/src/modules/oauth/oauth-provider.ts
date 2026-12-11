import { AppConfig } from '../../config/app-config.service';

export type OAuthProviderId = 'google' | 'microsoft';
/** What the grant is for. 'identity' creates/signs in a user; 'calendar' reads their free/busy. */
export type OAuthPurpose = 'identity' | 'calendar';

export interface OAuthIdentity {
  providerUserId: string;
  email: string;
  fullName: string;
  /** Extra profile fields from the provider (avatar, locale, verified email, ...). */
  profile: Record<string, unknown>;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number | null;
  scope: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
}

/**
 * Every provider implements this contract. Adding a provider means adding one class to the
 * registry in oauth.module.ts — the controller, state handling and token storage stay generic.
 */
export interface OAuthProvider {
  readonly id: OAuthProviderId;
  /** False when credentials are not configured; the provider is then hidden from the UI. */
  enabled(cfg: AppConfig): boolean;
  /** Scopes requested for a given purpose. Calendar providers must grant free/busy read access. */
  scopes(purpose: OAuthPurpose): string;
  /** Build the consent URL. `state` is an opaque, signed, single-use value. */
  authorizationUrl(cfg: AppConfig, state: string, purpose: OAuthPurpose): string;
  /** Exchange an authorization code for tokens. */
  exchangeCode(cfg: AppConfig, code: string, redirectUri: string): Promise<OAuthTokens>;
  /** Refresh an access token. Returns null when the provider has no refresh token. */
  refresh(cfg: AppConfig, refreshToken: string): Promise<OAuthTokens | null>;
  /** Read the user's identity from the provider. */
  identity(cfg: AppConfig, accessToken: string): Promise<OAuthIdentity>;
}
