import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { IdentityProvider, Locale, OAuthClientApp, RoleType, UserStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService, type SessionMeta } from './auth.service.js';

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const STATE_TTL_MS = 10 * 60 * 1000;
const EXCHANGE_TTL_MS = 60 * 1000;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const random = (bytes = 32) => randomBytes(bytes).toString('base64url');

export type GoogleClient = 'mobile' | 'desktop';
/** Error codes sent back to the frontend in the URL fragment (never details). */
export type GoogleLoginError = 'cancelled' | 'failed' | 'state_invalid' | 'email_unverified' | 'email_in_use' | 'account_inactive' | 'not_configured';

export class GoogleLoginFailure extends Error {
  constructor(readonly reason: GoogleLoginError, detail?: string) { super(detail ?? reason); }
}

export type GoogleClaims = JWTPayload & {
  sub: string; email?: string; email_verified?: boolean; nonce?: string; hd?: string;
  name?: string; given_name?: string; family_name?: string; picture?: string;
};

type GoogleConfig = { clientId: string; clientSecret: string; callbackUrl: string; frontendUrl: string };

@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger(GoogleAuthService.name);
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly auth: AuthService) {}

  static parseClient(value: unknown): GoogleClient | undefined {
    return value === 'mobile' || value === 'desktop' ? value : undefined;
  }

  /** Frontend address for a client app, from configuration only (never from the request). */
  frontendUrl(client: GoogleClient): string | undefined {
    const raw = this.config.get<string>(client === 'mobile' ? 'GOOGLE_REDIRECT_MOBILE_URL' : 'GOOGLE_REDIRECT_DESKTOP_URL')?.trim();
    if (!raw) return undefined;
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname) ? url.toString() : undefined;
    } catch { return undefined; }
  }

  private settings(client: GoogleClient): GoogleConfig {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID')?.trim();
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET')?.trim();
    const callbackUrl = this.config.get<string>('GOOGLE_CALLBACK_URL')?.trim();
    const frontendUrl = this.frontendUrl(client);
    if (!clientId || !clientSecret || !callbackUrl || !frontendUrl) throw new ServiceUnavailableException({ code: 'AUTH_GOOGLE_NOT_CONFIGURED' });
    return { clientId, clientSecret, callbackUrl, frontendUrl };
  }

  /** Builds the Google authorization URL (code flow + PKCE S256 + nonce) and stores the pending request. */
  async start(client: GoogleClient): Promise<string> {
    const { clientId, callbackUrl } = this.settings(client);
    const state = `${client}.${random()}`; // client prefix lets error redirects reach the right app
    const codeVerifier = random(48);
    const nonce = random();
    const now = Date.now();
    await this.prisma.oAuthLoginState.deleteMany({ where: { expiresAt: { lt: new Date(now - 60 * 60 * 1000) } } });
    await this.prisma.oAuthExchangeCode.deleteMany({ where: { expiresAt: { lt: new Date(now - 60 * 60 * 1000) } } });
    await this.prisma.oAuthLoginState.create({ data: { provider: IdentityProvider.GOOGLE, client: toClientApp(client), stateHash: sha256(state),
      codeVerifier, nonce, expiresAt: new Date(now + STATE_TTL_MS) } });
    const url = new URL(GOOGLE_AUTHORIZE_URL);
    url.search = new URLSearchParams({
      client_id: clientId, redirect_uri: callbackUrl, response_type: 'code', scope: 'openid email profile',
      state, nonce, code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'), code_challenge_method: 'S256',
      prompt: 'select_account', access_type: 'online',
    }).toString();
    return url.toString();
  }

  /**
   * Handles Google's redirect. Always resolves to a frontend URL: `#code=…` on success, `#error=…` otherwise.
   * Returns undefined only when no frontend can be determined (unknown client), so the caller answers 400.
   */
  async callback(query: { state?: unknown; code?: unknown; error?: unknown }): Promise<string | undefined> {
    const state = typeof query.state === 'string' && query.state.length <= 200 ? query.state : '';
    const client = GoogleAuthService.parseClient(state.split('.')[0]);
    const frontend = client ? this.frontendUrl(client) : undefined;
    if (!client || !frontend) return undefined;
    const redirect = (params: Record<string, string>) => `${frontend.split('#')[0]}#${new URLSearchParams(params).toString()}`;
    try {
      const pending = await this.claimState(state, client);
      if (typeof query.error === 'string') throw new GoogleLoginFailure(query.error === 'access_denied' ? 'cancelled' : 'failed', `google error ${query.error.slice(0, 60)}`);
      if (typeof query.code !== 'string' || !query.code || query.code.length > 2048) throw new GoogleLoginFailure('failed', 'missing code');
      const settings = this.settings(client);
      const idToken = await this.exchangeCode(query.code, pending.codeVerifier, settings);
      const claims = await this.verifyIdToken(idToken, settings.clientId);
      if (!claims.nonce || claims.nonce !== pending.nonce) throw new GoogleLoginFailure('state_invalid', 'nonce mismatch');
      const userId = await this.resolveUser(claims);
      const code = random();
      await this.prisma.oAuthExchangeCode.create({ data: { userId, client: toClientApp(client), codeHash: sha256(code), expiresAt: new Date(Date.now() + EXCHANGE_TTL_MS) } });
      return redirect({ code });
    } catch (error) {
      if (error instanceof GoogleLoginFailure) {
        this.logger.warn(`Google sign-in refused: ${error.reason}`);
        return redirect({ error: error.reason });
      }
      if (error instanceof ServiceUnavailableException) return redirect({ error: 'not_configured' });
      this.logger.error(`Google sign-in failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return redirect({ error: 'failed' });
    }
  }

  /** Trades the one-time code from the callback for a normal session (same payload as password login). */
  async exchange(code: string, client: GoogleClient | undefined, meta: SessionMeta) {
    const record = await this.prisma.oAuthExchangeCode.findUnique({ where: { codeHash: sha256(code) }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt <= new Date() || (client && record.client !== toClientApp(client))) throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN' });
    const claimed = await this.prisma.oAuthExchangeCode.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN' });
    if (!canSignIn(record.user)) throw new UnauthorizedException({ code: 'AUTH_INVALID_CREDENTIALS' });
    return this.auth.createSession(record.userId, meta, 'AUTH_LOGIN_GOOGLE');
  }

  private async claimState(state: string, client: GoogleClient) {
    const pending = state ? await this.prisma.oAuthLoginState.findUnique({ where: { stateHash: sha256(state) } }) : null;
    if (!pending || pending.provider !== IdentityProvider.GOOGLE || pending.usedAt || pending.expiresAt <= new Date() || pending.client !== toClientApp(client)) throw new GoogleLoginFailure('state_invalid', 'unknown or expired state');
    const claimed = await this.prisma.oAuthLoginState.updateMany({ where: { id: pending.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new GoogleLoginFailure('state_invalid', 'state already used');
    return pending;
  }

  /** Calls Google's token endpoint with the PKCE verifier. Protected so tests can replace it. */
  protected async exchangeCode(code: string, codeVerifier: string, settings: GoogleConfig): Promise<string> {
    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ code, code_verifier: codeVerifier, client_id: settings.clientId, client_secret: settings.clientSecret,
        redirect_uri: settings.callbackUrl, grant_type: 'authorization_code' }),
    });
    const body = await response.json().catch(() => ({})) as { id_token?: unknown; error?: unknown };
    if (!response.ok || typeof body.id_token !== 'string') throw new GoogleLoginFailure('failed', `token endpoint ${response.status} ${typeof body.error === 'string' ? body.error.slice(0, 60) : ''}`);
    return body.id_token;
  }

  /** Verifies the ID token signature (Google JWKS), issuer, audience and expiry. Protected so tests can replace it. */
  protected async verifyIdToken(idToken: string, clientId: string): Promise<GoogleClaims> {
    try {
      const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, { issuer: GOOGLE_ISSUERS, audience: clientId, clockTolerance: 30 });
      return payload as GoogleClaims;
    } catch (error) {
      throw new GoogleLoginFailure('failed', `id token rejected: ${error instanceof Error ? error.message : 'invalid'}`);
    }
  }

  /** Finds or creates the account for verified Google claims. Exported for tests through the public callback. */
  async resolveUser(claims: GoogleClaims): Promise<string> {
    if (!claims.sub || typeof claims.sub !== 'string') throw new GoogleLoginFailure('failed', 'missing subject');
    const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
    if (!email || claims.email_verified !== true) throw new GoogleLoginFailure('email_unverified');
    const subject = claims.sub.slice(0, 255);

    const identity = await this.prisma.userIdentity.findUnique({ where: { provider_providerSubject: { provider: IdentityProvider.GOOGLE, providerSubject: subject } }, include: { user: true } });
    if (identity) {
      if (identity.user.deletedAt || !canSignIn(identity.user)) throw new GoogleLoginFailure('account_inactive');
      await this.prisma.userIdentity.update({ where: { id: identity.id }, data: { lastLoginAt: new Date(), email } });
      return identity.userId;
    }

    const existing = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (existing) {
      // Google only vouches for the address of Gmail accounts and Workspace domains (hd claim); other addresses must sign in with their password.
      if (!isGoogleAuthoritative(email, claims.hd)) throw new GoogleLoginFailure('email_in_use');
      if (existing.status === UserStatus.SUSPENDED || existing.status === UserStatus.DEACTIVATED) throw new GoogleLoginFailure('account_inactive');
      const now = new Date();
      const unverified = existing.status === UserStatus.PENDING_VERIFICATION || !existing.emailVerifiedAt;
      await this.prisma.$transaction(async (tx) => {
        if (unverified) {
          // Someone may have registered this address without owning it: drop that password and its sessions before linking.
          await tx.user.update({ where: { id: existing.id }, data: { passwordHash: null, status: UserStatus.ACTIVE, emailVerifiedAt: now } });
          await tx.userSession.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: now, revokeReason: 'google_link_unverified' } });
          await tx.refreshToken.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: now } });
        }
        await tx.userIdentity.create({ data: { userId: existing.id, provider: IdentityProvider.GOOGLE, providerSubject: subject, email, lastLoginAt: now } });
        await tx.auditLog.create({ data: { actorId: existing.id, action: 'AUTH_GOOGLE_LINKED', entityType: 'User', entityId: existing.id, metadata: { previouslyUnverified: unverified } } });
      });
      return existing.id;
    }

    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { email, passwordHash: null, status: UserStatus.ACTIVE, emailVerifiedAt: now,
        profile: { create: { firstName: text(claims.given_name, 100), lastName: text(claims.family_name, 100), displayName: text(claims.name, 150),
          avatarUrl: safeAvatar(claims.picture), preferredLocale: Locale.FR } },
        roles: { create: { role: RoleType.CUSTOMER } },
        identities: { create: { provider: IdentityProvider.GOOGLE, providerSubject: subject, email, lastLoginAt: now } } } });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'AUTH_REGISTERED_GOOGLE', entityType: 'User', entityId: user.id } });
      return user.id;
    });
  }
}

function toClientApp(client: GoogleClient) { return client === 'mobile' ? OAuthClientApp.MOBILE : OAuthClientApp.DESKTOP; }
function canSignIn(user: { status: UserStatus; deletedAt: Date | null }) {
  return !user.deletedAt && (user.status === UserStatus.ACTIVE || user.status === UserStatus.LOCKED);
}
function isGoogleAuthoritative(email: string, hd?: string) {
  const domain = email.split('@')[1] ?? '';
  return domain === 'gmail.com' || domain === 'googlemail.com' || (typeof hd === 'string' && hd.toLowerCase() === domain);
}
function text(value: unknown, max: number) { return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined; }
function safeAvatar(value: unknown) {
  if (typeof value !== 'string' || value.length > 1000) return undefined;
  try { return new URL(value).protocol === 'https:' ? value : undefined; } catch { return undefined; }
}
