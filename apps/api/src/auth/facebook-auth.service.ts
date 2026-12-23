import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IdentityProvider, Locale, OAuthClientApp, RoleType, UserStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GoogleAuthService, type GoogleClient } from './google-auth.service.js';

const STATE_TTL_MS = 10 * 60 * 1000;
const EXCHANGE_TTL_MS = 60 * 1000;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const random = (bytes = 32) => randomBytes(bytes).toString('base64url');

export type FacebookLoginError = 'cancelled' | 'failed' | 'state_invalid' | 'email_in_use' | 'account_inactive' | 'not_configured';
export class FacebookLoginFailure extends Error {
  constructor(readonly reason: FacebookLoginError, detail?: string) { super(detail ?? reason); }
}

/** Profile fields read from the Graph API after the token was checked against our app. */
export type FacebookProfile = { id: string; email?: string; name?: string; first_name?: string; last_name?: string; picture?: { data?: { url?: string } } };
type FacebookConfig = { appId: string; appSecret: string; callbackUrl: string; graphVersion: string; frontendUrl: string };

/**
 * Facebook Login, server side (manual "code" flow): state stored server-side and single use, code exchanged with the app secret,
 * token checked with debug_token (our app id, same user), profile read with appsecret_proof.
 * Meta's web manual flow documents no PKCE, so the confidential client secret plus the one-time state protect the exchange.
 */
@Injectable()
export class FacebookAuthService {
  private readonly logger = new Logger(FacebookAuthService.name);
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  frontendUrl(client: GoogleClient): string | undefined {
    const raw = this.config.get<string>(client === 'mobile' ? 'FACEBOOK_REDIRECT_MOBILE_URL' : 'FACEBOOK_REDIRECT_DESKTOP_URL')?.trim();
    if (!raw) return undefined;
    try {
      const url = new URL(raw);
      return url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname) ? url.toString() : undefined;
    } catch { return undefined; }
  }

  private settings(client: GoogleClient): FacebookConfig {
    const appId = this.config.get<string>('FACEBOOK_APP_ID')?.trim();
    const appSecret = this.config.get<string>('FACEBOOK_APP_SECRET')?.trim();
    const callbackUrl = this.config.get<string>('FACEBOOK_CALLBACK_URL')?.trim();
    const graphVersion = this.config.get<string>('FACEBOOK_GRAPH_VERSION')?.trim() || 'v27.0';
    const frontendUrl = this.frontendUrl(client);
    if (!appId || !appSecret || !callbackUrl || !frontendUrl || !/^v\d+\.\d+$/.test(graphVersion)) throw new ServiceUnavailableException({ code: 'AUTH_FACEBOOK_NOT_CONFIGURED' });
    return { appId, appSecret, callbackUrl, graphVersion, frontendUrl };
  }

  async start(client: GoogleClient): Promise<string> {
    const { appId, callbackUrl, graphVersion } = this.settings(client);
    const state = `${client}.${random()}`;
    await this.prisma.oAuthLoginState.create({ data: { provider: IdentityProvider.FACEBOOK, client: toClientApp(client), stateHash: sha256(state),
      codeVerifier: '-', nonce: '-', expiresAt: new Date(Date.now() + STATE_TTL_MS) } });
    const url = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
    url.search = new URLSearchParams({ client_id: appId, redirect_uri: callbackUrl, state, response_type: 'code', scope: 'public_profile,email' }).toString();
    return url.toString();
  }

  /** Always resolves to a configured frontend URL with #code=… or #error=…; undefined when the app cannot be determined. */
  async callback(query: { state?: unknown; code?: unknown; error?: unknown; error_reason?: unknown }): Promise<string | undefined> {
    const state = typeof query.state === 'string' && query.state.length <= 200 ? query.state : '';
    const client = GoogleAuthService.parseClient(state.split('.')[0]);
    const frontend = client ? this.frontendUrl(client) : undefined;
    if (!client || !frontend) return undefined;
    const redirect = (params: Record<string, string>) => `${frontend.split('#')[0]}#${new URLSearchParams(params).toString()}`;
    try {
      await this.claimState(state, client);
      if (typeof query.error === 'string') throw new FacebookLoginFailure(query.error === 'access_denied' || query.error_reason === 'user_denied' ? 'cancelled' : 'failed', `facebook error ${query.error.slice(0, 60)}`);
      if (typeof query.code !== 'string' || !query.code || query.code.length > 2048) throw new FacebookLoginFailure('failed', 'missing code');
      const settings = this.settings(client);
      const accessToken = await this.exchangeCode(query.code, settings);
      const profile = await this.fetchProfile(accessToken, settings);
      const userId = await this.resolveUser(profile);
      const code = random();
      await this.prisma.oAuthExchangeCode.create({ data: { userId, client: toClientApp(client), codeHash: sha256(code), expiresAt: new Date(Date.now() + EXCHANGE_TTL_MS) } });
      return redirect({ code });
    } catch (error) {
      if (error instanceof FacebookLoginFailure) { this.logger.warn(`Facebook sign-in refused: ${error.reason}`); return redirect({ error: error.reason }); }
      if (error instanceof ServiceUnavailableException) return redirect({ error: 'not_configured' });
      this.logger.error(`Facebook sign-in failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      return redirect({ error: 'failed' });
    }
  }

  private async claimState(state: string, client: GoogleClient) {
    const pending = state ? await this.prisma.oAuthLoginState.findUnique({ where: { stateHash: sha256(state) } }) : null;
    if (!pending || pending.provider !== IdentityProvider.FACEBOOK || pending.usedAt || pending.expiresAt <= new Date() || pending.client !== toClientApp(client)) throw new FacebookLoginFailure('state_invalid', 'unknown or expired state');
    const claimed = await this.prisma.oAuthLoginState.updateMany({ where: { id: pending.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new FacebookLoginFailure('state_invalid', 'state already used');
  }

  /** Graph API call (GET, JSON). Protected so tests can replace the network. */
  protected async graph(url: URL): Promise<Record<string, unknown>> {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const body = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok) throw new FacebookLoginFailure('failed', `graph ${response.status}`);
    return body;
  }

  private async exchangeCode(code: string, settings: FacebookConfig): Promise<string> {
    const url = new URL(`https://graph.facebook.com/${settings.graphVersion}/oauth/access_token`);
    url.search = new URLSearchParams({ client_id: settings.appId, client_secret: settings.appSecret, redirect_uri: settings.callbackUrl, code }).toString();
    const body = await this.graph(url);
    if (typeof body.access_token !== 'string') throw new FacebookLoginFailure('failed', 'no access token');
    return body.access_token;
  }

  private async fetchProfile(accessToken: string, settings: FacebookConfig): Promise<FacebookProfile> {
    // The token must have been issued to our app and still be valid.
    const debug = new URL(`https://graph.facebook.com/${settings.graphVersion}/debug_token`);
    debug.search = new URLSearchParams({ input_token: accessToken, access_token: `${settings.appId}|${settings.appSecret}` }).toString();
    const info = (await this.graph(debug)).data as { app_id?: unknown; is_valid?: unknown; user_id?: unknown } | undefined;
    if (!info || info.is_valid !== true || String(info.app_id) !== settings.appId || typeof info.user_id !== 'string') throw new FacebookLoginFailure('failed', 'token not issued to this app');
    const me = new URL(`https://graph.facebook.com/${settings.graphVersion}/me`);
    me.search = new URLSearchParams({ fields: 'id,name,first_name,last_name,email,picture.type(large)', access_token: accessToken,
      appsecret_proof: createHmac('sha256', settings.appSecret).update(accessToken).digest('hex') }).toString();
    const profile = await this.graph(me) as FacebookProfile;
    if (typeof profile.id !== 'string' || profile.id !== info.user_id) throw new FacebookLoginFailure('failed', 'profile does not match token');
    return profile;
  }

  /**
   * Stricter than Google: Facebook gives no email_verified flag, so an email is never used to join an existing account.
   * New accounts keep the address but stay "email not verified" until the user confirms it another way.
   */
  async resolveUser(profile: FacebookProfile): Promise<string> {
    const subject = profile.id.slice(0, 255);
    const identity = await this.prisma.userIdentity.findUnique({ where: { provider_providerSubject: { provider: IdentityProvider.FACEBOOK, providerSubject: subject } }, include: { user: true } });
    if (identity) {
      if (identity.user.deletedAt || !(identity.user.status === UserStatus.ACTIVE || identity.user.status === UserStatus.LOCKED)) throw new FacebookLoginFailure('account_inactive');
      await this.prisma.userIdentity.update({ where: { id: identity.id }, data: { lastLoginAt: new Date() } });
      return identity.userId;
    }
    const email = typeof profile.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email) && profile.email.length <= 320 ? profile.email.trim().toLowerCase() : undefined;
    if (email && await this.prisma.user.findFirst({ where: { email }, select: { id: true } })) throw new FacebookLoginFailure('email_in_use');
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email, passwordHash: null, status: UserStatus.ACTIVE, emailVerifiedAt: null,
          profile: { create: { firstName: text(profile.first_name, 100), lastName: text(profile.last_name, 100), displayName: text(profile.name, 150),
            avatarUrl: safeAvatar(profile.picture?.data?.url), preferredLocale: Locale.FR } },
          roles: { create: { role: RoleType.CUSTOMER } },
          identities: { create: { provider: IdentityProvider.FACEBOOK, providerSubject: subject, email, lastLoginAt: now } } } });
        await tx.auditLog.create({ data: { actorId: user.id, action: 'AUTH_REGISTERED_FACEBOOK', entityType: 'User', entityId: user.id, metadata: { emailProvided: Boolean(email) } } });
        return user.id;
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') throw new FacebookLoginFailure('email_in_use');
      throw error;
    }
  }

  /**
   * Meta "data deletion request" callback: verifies signed_request with the app secret, removes the Facebook link
   * and returns the status URL and confirmation code Meta shows to the person.
   */
  async dataDeletion(signedRequest: unknown): Promise<{ url: string; confirmation_code: string }> {
    const appSecret = this.config.get<string>('FACEBOOK_APP_SECRET')?.trim();
    if (!appSecret) throw new ServiceUnavailableException({ code: 'AUTH_FACEBOOK_NOT_CONFIGURED' });
    const payload = FacebookAuthService.verifySignedRequest(signedRequest, appSecret);
    if (!payload || typeof payload.user_id !== 'string') throw new BadRequestException({ code: 'AUTH_FACEBOOK_SIGNED_REQUEST_INVALID' });
    const confirmation = random(12);
    const identity = await this.prisma.userIdentity.findUnique({ where: { provider_providerSubject: { provider: IdentityProvider.FACEBOOK, providerSubject: payload.user_id } } });
    if (identity) {
      await this.prisma.$transaction([
        this.prisma.userIdentity.delete({ where: { id: identity.id } }),
        this.prisma.auditLog.create({ data: { actorId: identity.userId, action: 'AUTH_FACEBOOK_DATA_DELETED', entityType: 'UserIdentity', entityId: identity.id, metadata: { confirmation } } }),
      ]);
    }
    const base = this.frontendUrl('desktop') ?? '';
    const statusUrl = base ? new URL('/donnees-facebook', base) : undefined;
    statusUrl?.searchParams.set('code', confirmation);
    return { url: statusUrl?.toString() ?? '', confirmation_code: confirmation };
  }

  static verifySignedRequest(value: unknown, appSecret: string): Record<string, unknown> | undefined {
    if (typeof value !== 'string' || value.length > 4096) return undefined;
    const [signature, payload] = value.split('.', 2);
    if (!signature || !payload) return undefined;
    const expected = createHmac('sha256', appSecret).update(payload).digest();
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
      return typeof data.algorithm === 'string' && data.algorithm.toUpperCase() === 'HMAC-SHA256' ? data : undefined;
    } catch { return undefined; }
  }
}

function toClientApp(client: GoogleClient) { return client === 'mobile' ? OAuthClientApp.MOBILE : OAuthClientApp.DESKTOP; }
function text(value: unknown, max: number) { return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined; }
function safeAvatar(value: unknown) {
  if (typeof value !== 'string' || value.length > 1000) return undefined;
  try { return new URL(value).protocol === 'https:' ? value : undefined; } catch { return undefined; }
}
