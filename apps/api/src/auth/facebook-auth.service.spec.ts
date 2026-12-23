import { createHash, createHmac } from 'node:crypto';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { FacebookAuthService, type FacebookProfile } from './facebook-auth.service.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const env: Record<string, string> = {
  FACEBOOK_APP_ID: '1234567890', FACEBOOK_APP_SECRET: 'test-app-secret', FACEBOOK_GRAPH_VERSION: 'v27.0',
  FACEBOOK_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/facebook/callback',
  FACEBOOK_REDIRECT_MOBILE_URL: 'http://localhost:3002/auth/facebook', FACEBOOK_REDIRECT_DESKTOP_URL: 'http://localhost:3001/auth/facebook',
};

type Graph = (url: URL) => Promise<Record<string, unknown>>;
function setup(options: { config?: Record<string, string>; profile?: Partial<FacebookProfile>; debug?: Record<string, unknown>; graph?: Graph } = {}) {
  const tx = { user: { create: vi.fn().mockResolvedValue({ id: 'new-user' }) }, auditLog: { create: vi.fn() } };
  const prisma = {
    oAuthLoginState: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    oAuthExchangeCode: { create: vi.fn() },
    userIdentity: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn(), delete: vi.fn() },
    user: { findFirst: vi.fn().mockResolvedValue(null) },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn((arg: unknown) => typeof arg === 'function' ? (arg as (client: typeof tx) => unknown)(tx) : Promise.all(arg as unknown[])),
  };
  const values = options.config ?? env;
  const service = new FacebookAuthService(prisma as never, { get: vi.fn((key: string) => values[key]) } as never);
  const profile = { id: 'fb-1', name: 'Rasoa Be', first_name: 'Rasoa', last_name: 'Be', email: 'Rasoa@example.mg', ...options.profile };
  const calls: URL[] = [];
  // Graph API replaced: no network in unit tests.
  const graph: Graph = options.graph ?? (async (url) => {
    calls.push(url);
    if (url.pathname.endsWith('/oauth/access_token')) return { access_token: 'user-token' };
    if (url.pathname.endsWith('/debug_token')) return { data: { app_id: '1234567890', is_valid: true, user_id: 'fb-1', ...options.debug } };
    return profile;
  });
  vi.spyOn(service as unknown as { graph: Graph }, 'graph').mockImplementation(graph);
  prisma.oAuthLoginState.findUnique.mockResolvedValue({ id: 'state-1', provider: 'FACEBOOK', client: 'DESKTOP', usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
  return { service, prisma, tx, calls };
}
const fragment = (url?: string) => new URLSearchParams(url?.split('#')[1] ?? '');
const callback = (service: FacebookAuthService, extra: Record<string, string> = { code: 'fb-code' }) => service.callback({ state: 'desktop.abc', ...extra });

describe('FacebookAuthService', () => {
  it('builds the dialog URL with the pinned Graph version and stores only the state hash', async () => {
    const { service, prisma } = setup();
    const url = new URL(await service.start('desktop'));
    expect(url.origin + url.pathname).toBe('https://www.facebook.com/v27.0/dialog/oauth');
    expect(url.searchParams.get('client_id')).toBe('1234567890');
    expect(url.searchParams.get('scope')).toBe('public_profile,email');
    expect(url.searchParams.get('redirect_uri')).toBe(env.FACEBOOK_CALLBACK_URL);
    const state = url.searchParams.get('state')!;
    expect(state.startsWith('desktop.')).toBe(true);
    const stored = prisma.oAuthLoginState.create.mock.calls[0][0].data;
    expect(stored).toMatchObject({ provider: 'FACEBOOK', client: 'DESKTOP', stateHash: sha256(state) });
    expect(url.toString()).not.toContain('test-app-secret');
  });

  it('answers 503 AUTH_FACEBOOK_NOT_CONFIGURED without an app id', async () => {
    const { service } = setup({ config: { ...env, FACEBOOK_APP_ID: '' } });
    await expect(service.start('mobile')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('refuses an unknown state, a Google state and a state already used', async () => {
    const a = setup(); a.prisma.oAuthLoginState.findUnique.mockResolvedValue(null);
    expect(fragment(await callback(a.service)).get('error')).toBe('state_invalid');
    const b = setup(); b.prisma.oAuthLoginState.findUnique.mockResolvedValue({ id: 's', provider: 'GOOGLE', client: 'DESKTOP', usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
    expect(fragment(await callback(b.service)).get('error')).toBe('state_invalid');
    const c = setup(); c.prisma.oAuthLoginState.updateMany.mockResolvedValue({ count: 0 });
    expect(fragment(await callback(c.service)).get('error')).toBe('state_invalid');
    expect(await a.service.callback({ state: 'evil.abc', code: 'x' })).toBeUndefined();
  });

  it('reports a cancelled login', async () => {
    const { service, prisma } = setup();
    const target = await callback(service, { error: 'access_denied', error_reason: 'user_denied' });
    expect(target?.startsWith('http://localhost:3001/auth/facebook#')).toBe(true);
    expect(fragment(target).get('error')).toBe('cancelled');
    expect(prisma.oAuthExchangeCode.create).not.toHaveBeenCalled();
  });

  it('refuses a token issued to another app', async () => {
    const { service, prisma } = setup({ debug: { app_id: '999' } });
    expect(fragment(await callback(service)).get('error')).toBe('failed');
    expect(prisma.oAuthExchangeCode.create).not.toHaveBeenCalled();
  });

  it('refuses a profile that does not match the token user', async () => {
    const { service } = setup({ profile: { id: 'someone-else' } });
    expect(fragment(await callback(service)).get('error')).toBe('failed');
  });

  it('signs in a linked Facebook identity and sends appsecret_proof', async () => {
    const { service, prisma, calls } = setup();
    prisma.userIdentity.findUnique.mockResolvedValue({ id: 'id-1', userId: 'user-1', user: { status: 'ACTIVE', deletedAt: null } });
    const code = fragment(await callback(service)).get('code');
    expect(code).toBeTruthy();
    expect(prisma.oAuthExchangeCode.create.mock.calls[0][0].data).toMatchObject({ userId: 'user-1', client: 'DESKTOP', codeHash: sha256(code!) });
    const me = calls.find((url) => url.pathname.endsWith('/me'))!;
    expect(me.searchParams.get('appsecret_proof')).toBe(createHmac('sha256', 'test-app-secret').update('user-token').digest('hex'));
  });

  it('creates a customer with an unverified email when the address is free', async () => {
    const { service, tx } = setup();
    expect(fragment(await callback(service)).get('code')).toBeTruthy();
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ email: 'rasoa@example.mg', passwordHash: null, emailVerifiedAt: null, roles: { create: { role: 'CUSTOMER' } } });
    expect(data.identities.create).toMatchObject({ provider: 'FACEBOOK', providerSubject: 'fb-1' });
  });

  it('never joins an existing account that uses the same email', async () => {
    const { service, prisma, tx } = setup();
    prisma.user.findFirst.mockResolvedValue({ id: 'existing' });
    expect(fragment(await callback(service)).get('error')).toBe('email_in_use');
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it('creates an account without email when Facebook gives none', async () => {
    const { service, tx } = setup({ profile: { email: undefined } });
    expect(fragment(await callback(service)).get('code')).toBeTruthy();
    expect(tx.user.create.mock.calls[0][0].data.email).toBeUndefined();
  });

  it('refuses a disabled account', async () => {
    const { service, prisma } = setup();
    prisma.userIdentity.findUnique.mockResolvedValue({ id: 'id-1', userId: 'user-1', user: { status: 'SUSPENDED', deletedAt: null } });
    expect(fragment(await callback(service)).get('error')).toBe('account_inactive');
  });

  describe('data deletion', () => {
    const sign = (payload: object, secret = 'test-app-secret') => {
      const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
      return `${createHmac('sha256', secret).update(body).digest('base64url')}.${body}`;
    };

    it('verifies signed_request, removes the link and returns url + confirmation_code', async () => {
      const { service, prisma } = setup();
      prisma.userIdentity.findUnique.mockResolvedValue({ id: 'id-1', userId: 'user-1' });
      const result = await service.dataDeletion(sign({ algorithm: 'HMAC-SHA256', user_id: 'fb-1', issued_at: 1 }));
      expect(prisma.userIdentity.delete).toHaveBeenCalledWith({ where: { id: 'id-1' } });
      expect(result.confirmation_code).toMatch(/^[\w-]{10,}$/);
      expect(result.url).toBe(`http://localhost:3001/donnees-facebook?code=${result.confirmation_code}`);
    });

    it('rejects a request signed with another secret or a bad algorithm', async () => {
      const { service, prisma } = setup();
      await expect(service.dataDeletion(sign({ algorithm: 'HMAC-SHA256', user_id: 'fb-1' }, 'other'))).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.dataDeletion(sign({ algorithm: 'none', user_id: 'fb-1' }))).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.dataDeletion('garbage')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.userIdentity.delete).not.toHaveBeenCalled();
    });
  });
});
