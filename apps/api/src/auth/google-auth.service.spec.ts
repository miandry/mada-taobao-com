import { createHash } from 'node:crypto';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { GoogleAuthService, type GoogleClaims } from './google-auth.service.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const env: Record<string, string> = {
  GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'test-secret',
  GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
  GOOGLE_REDIRECT_MOBILE_URL: 'http://localhost:3002/auth/google', GOOGLE_REDIRECT_DESKTOP_URL: 'http://localhost:3001/auth/google',
};

function setup(options: { claims?: Partial<GoogleClaims>; config?: Record<string, string> } = {}) {
  const tx = {
    user: { update: vi.fn(), create: vi.fn().mockResolvedValue({ id: 'new-user' }) },
    userSession: { updateMany: vi.fn() }, refreshToken: { updateMany: vi.fn() },
    userIdentity: { create: vi.fn() }, auditLog: { create: vi.fn() },
  };
  const prisma = {
    oAuthLoginState: { deleteMany: vi.fn(), create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    oAuthExchangeCode: { deleteMany: vi.fn(), create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    userIdentity: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() },
    user: { findFirst: vi.fn().mockResolvedValue(null) },
    $transaction: vi.fn((callback: (client: typeof tx) => unknown) => callback(tx)),
  };
  const values = options.config ?? env;
  const config = { get: vi.fn((key: string) => values[key]) };
  const auth = { createSession: vi.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 }) };
  const service = new GoogleAuthService(prisma as never, config as never, auth as never);
  const claims: GoogleClaims = { sub: 'google-sub-1', email: 'Rasoa@gmail.com', email_verified: true, nonce: 'nonce-1', given_name: 'Rasoa', family_name: 'Be', ...options.claims };
  // Google's token endpoint and JWKS check are replaced: no network in unit tests.
  const exchangeCode = vi.spyOn(service as unknown as { exchangeCode: () => Promise<string> }, 'exchangeCode').mockResolvedValue('id-token');
  const verifyIdToken = vi.spyOn(service as unknown as { verifyIdToken: () => Promise<GoogleClaims> }, 'verifyIdToken').mockResolvedValue(claims);
  const pending = { id: 'state-1', provider: 'GOOGLE', client: 'MOBILE', codeVerifier: 'verifier-1', nonce: 'nonce-1', usedAt: null, expiresAt: new Date(Date.now() + 60_000) };
  prisma.oAuthLoginState.findUnique.mockResolvedValue(pending);
  return { service, prisma, tx, auth, exchangeCode, verifyIdToken };
}

const fragment = (url?: string) => new URLSearchParams(url?.split('#')[1] ?? '');

describe('GoogleAuthService', () => {
  it('builds a PKCE S256 authorization request and stores only the state hash', async () => {
    const { service, prisma } = setup();
    const url = new URL(await service.start('desktop'));
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('prompt')).toBe('select_account');
    const state = url.searchParams.get('state')!;
    expect(state.startsWith('desktop.')).toBe(true);
    const stored = prisma.oAuthLoginState.create.mock.calls[0][0].data;
    expect(stored.stateHash).toBe(sha256(state));
    expect(url.searchParams.get('code_challenge')).toBe(createHash('sha256').update(stored.codeVerifier).digest('base64url'));
    expect(url.searchParams.get('nonce')).toBe(stored.nonce);
  });

  it('answers 503 AUTH_GOOGLE_NOT_CONFIGURED without a client id', async () => {
    const { service } = setup({ config: { ...env, GOOGLE_CLIENT_ID: '' } });
    await expect(service.start('mobile')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects an unknown state and returns to the app with error=state_invalid', async () => {
    const { service, prisma, exchangeCode } = setup();
    prisma.oAuthLoginState.findUnique.mockResolvedValue(null);
    const target = await service.callback({ state: 'mobile.forged', code: 'abc' });
    expect(target?.startsWith('http://localhost:3002/auth/google#')).toBe(true);
    expect(fragment(target).get('error')).toBe('state_invalid');
    expect(exchangeCode).not.toHaveBeenCalled();
  });

  it('returns nothing for a state that names no known app (no open redirect)', async () => {
    const { service } = setup();
    expect(await service.callback({ state: 'https://evil.example.forged', code: 'abc' })).toBeUndefined();
  });

  it('rejects a nonce mismatch', async () => {
    const { service, prisma } = setup({ claims: { nonce: 'other' } });
    expect(fragment(await service.callback({ state: 'mobile.s', code: 'abc' })).get('error')).toBe('state_invalid');
    expect(prisma.oAuthExchangeCode.create).not.toHaveBeenCalled();
  });

  it('maps a cancelled Google consent to error=cancelled', async () => {
    const { service } = setup();
    expect(fragment(await service.callback({ state: 'mobile.s', error: 'access_denied' })).get('error')).toBe('cancelled');
  });

  it('refuses an unverified Google email', async () => {
    const { service, tx } = setup({ claims: { email_verified: false } });
    expect(fragment(await service.callback({ state: 'mobile.s', code: 'abc' })).get('error')).toBe('email_unverified');
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it('creates a verified customer for a new Google user and hands back a one-time code, not tokens', async () => {
    const { service, prisma, tx, exchangeCode } = setup();
    const target = await service.callback({ state: 'mobile.s', code: 'auth-code' });
    expect(exchangeCode).toHaveBeenCalledWith('auth-code', 'verifier-1', expect.any(Object));
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ email: 'rasoa@gmail.com', passwordHash: null, status: 'ACTIVE', roles: { create: { role: 'CUSTOMER' } } });
    expect(data.identities.create).toMatchObject({ provider: 'GOOGLE', providerSubject: 'google-sub-1' });
    const code = fragment(target).get('code')!;
    expect(code.length).toBeGreaterThanOrEqual(32);
    expect(target).not.toMatch(/token/i);
    expect(prisma.oAuthExchangeCode.create.mock.calls[0][0].data).toMatchObject({ userId: 'new-user', codeHash: sha256(code), client: 'MOBILE' });
  });

  it('signs in an already linked identity', async () => {
    const { service, prisma, tx } = setup();
    prisma.userIdentity.findUnique.mockResolvedValue({ id: 'identity-1', userId: 'linked-user', user: { status: 'ACTIVE', deletedAt: null } });
    await service.callback({ state: 'mobile.s', code: 'abc' });
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(prisma.oAuthExchangeCode.create.mock.calls[0][0].data.userId).toBe('linked-user');
  });

  it('links Google to an existing verified account with the same Gmail address', async () => {
    const { service, prisma, tx } = setup();
    prisma.user.findFirst.mockResolvedValue({ id: 'existing', status: 'ACTIVE', emailVerifiedAt: new Date(), deletedAt: null });
    await service.callback({ state: 'mobile.s', code: 'abc' });
    expect(tx.userIdentity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'existing', providerSubject: 'google-sub-1' }) });
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(prisma.oAuthExchangeCode.create.mock.calls[0][0].data.userId).toBe('existing');
  });

  it('drops the unknown password and sessions of an unverified account before linking it', async () => {
    const { service, prisma, tx } = setup();
    prisma.user.findFirst.mockResolvedValue({ id: 'pending', status: 'PENDING_VERIFICATION', emailVerifiedAt: null, deletedAt: null });
    await service.callback({ state: 'mobile.s', code: 'abc' });
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: 'pending' }, data: expect.objectContaining({ passwordHash: null, status: 'ACTIVE' }) });
    expect(tx.refreshToken.updateMany).toHaveBeenCalled();
  });

  it('does not link a non-Gmail address that Google does not vouch for', async () => {
    const { service, prisma, tx } = setup({ claims: { email: 'client@example.mg' } });
    prisma.user.findFirst.mockResolvedValue({ id: 'existing', status: 'ACTIVE', emailVerifiedAt: new Date(), deletedAt: null });
    expect(fragment(await service.callback({ state: 'mobile.s', code: 'abc' })).get('error')).toBe('email_in_use');
    expect(tx.userIdentity.create).not.toHaveBeenCalled();
  });

  it('exchanges a code once and opens a Google session', async () => {
    const { service, prisma, auth } = setup();
    prisma.oAuthExchangeCode.findUnique.mockResolvedValue({ id: 'c1', userId: 'u1', client: 'DESKTOP', usedAt: null, expiresAt: new Date(Date.now() + 30_000), user: { status: 'ACTIVE', deletedAt: null } });
    const meta = { ip: '127.0.0.1', headers: {} };
    await expect(service.exchange('x'.repeat(43), 'desktop', meta as never)).resolves.toMatchObject({ accessToken: 'a' });
    expect(auth.createSession).toHaveBeenCalledWith('u1', meta, 'AUTH_LOGIN_GOOGLE');
    prisma.oAuthExchangeCode.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.exchange('x'.repeat(43), 'desktop', meta as never)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired exchange code or one issued for the other app', async () => {
    const { service, prisma } = setup();
    prisma.oAuthExchangeCode.findUnique.mockResolvedValue({ id: 'c1', userId: 'u1', client: 'DESKTOP', usedAt: null, expiresAt: new Date(Date.now() - 1), user: { status: 'ACTIVE', deletedAt: null } });
    await expect(service.exchange('x'.repeat(43), 'desktop', {} as never)).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.oAuthExchangeCode.findUnique.mockResolvedValue({ id: 'c1', userId: 'u1', client: 'DESKTOP', usedAt: null, expiresAt: new Date(Date.now() + 30_000), user: { status: 'ACTIVE', deletedAt: null } });
    await expect(service.exchange('x'.repeat(43), 'mobile', {} as never)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
