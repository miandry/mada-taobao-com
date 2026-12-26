import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  it('creates an active account with an Argon2id hash and sends nothing at sign-up', async () => {
    const user = { id: 'user-1' };
    const tx = { user: { create: vi.fn().mockResolvedValue(user) }, auditLog: { create: vi.fn().mockResolvedValue({}) }, userVerification: { create: vi.fn() } };
    const prisma = { $transaction: vi.fn((callback) => callback(tx)) };
    const config = { get: vi.fn().mockReturnValue('https://app.example.mg') };
    const messages = { assertReady: vi.fn(() => { throw new Error('delivery must not be needed at sign-up'); }), send: vi.fn() };
    const service = new AuthService(prisma as never, config as never, messages as never);

    const result = await service.register({ email: '  USER@example.mg ', password: 'long-secure-passphrase', locale: 'mg' });

    expect(result).toEqual({ userId: user.id });
    expect(tx.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: 'user@example.mg', status: 'ACTIVE', passwordHash: expect.stringMatching(/^\$argon2id\$/) }) }));
    expect(tx.user.create.mock.calls[0][0].data).not.toHaveProperty('emailVerifiedAt');
    expect(tx.userVerification.create).not.toHaveBeenCalled();
    expect(messages.send).not.toHaveBeenCalled();
  });

  it('refuses a second account with the same e-mail', async () => {
    const prisma = { $transaction: vi.fn().mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' })) };
    const service = new AuthService(prisma as never, { get: vi.fn() } as never, { assertReady: vi.fn(), send: vi.fn() } as never);
    await expect(service.register({ email: 'a@example.mg', password: 'long-secure-passphrase' })).rejects.toMatchObject({ response: { code: 'AUTH_ACCOUNT_EXISTS' } });
  });

  describe('requestEmailVerification', () => {
    const make = (user: Record<string, unknown> | null, ready = true) => {
      const tx = { userVerification: { updateMany: vi.fn().mockResolvedValue({}), create: vi.fn().mockResolvedValue({}) } };
      const prisma = { user: { findUnique: vi.fn().mockResolvedValue(user) }, $transaction: vi.fn((callback) => callback(tx)) };
      const messages = { assertReady: vi.fn(() => { if (!ready) throw Object.assign(new Error('x'), { response: { code: 'AUTH_DELIVERY_UNAVAILABLE' } }); }), send: vi.fn().mockResolvedValue(undefined) };
      const service = new AuthService(prisma as never, { get: vi.fn().mockReturnValue('https://app.example.mg') } as never, messages as never);
      return { service, tx, messages };
    };
    const active = { id: 'u1', email: 'u@example.mg', status: 'ACTIVE', emailVerifiedAt: null, deletedAt: null, profile: { preferredLocale: 'MG' } };

    it('sends a one-day link to the address on the account', async () => {
      const { service, tx, messages } = make(active);
      await expect(service.requestEmailVerification('u1')).resolves.toEqual({ email: 'u@example.mg' });
      expect(tx.userVerification.updateMany).toHaveBeenCalled();
      expect(tx.userVerification.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ channel: 'EMAIL', target: 'u@example.mg', codeHash: expect.any(String) }) }));
      expect(messages.send).toHaveBeenCalledWith('EMAIL', 'u@example.mg', 'mg', 'account-verification', expect.stringMatching(/^https:\/\/app\.example\.mg\/verify-account#token=/));
    });
    it('answers 409 when the address is already verified', async () => {
      const { service, messages } = make({ ...active, emailVerifiedAt: new Date() });
      await expect(service.requestEmailVerification('u1')).rejects.toMatchObject({ response: { code: 'AUTH_EMAIL_ALREADY_VERIFIED' } });
      expect(messages.send).not.toHaveBeenCalled();
    });
    it('answers 400 when the account has no e-mail', async () => {
      const { service } = make({ ...active, email: null });
      await expect(service.requestEmailVerification('u1')).rejects.toMatchObject({ response: { code: 'AUTH_EMAIL_MISSING' } });
    });
    it('stores nothing when delivery is unavailable', async () => {
      const { service, tx } = make(active, false);
      await expect(service.requestEmailVerification('u1')).rejects.toMatchObject({ response: { code: 'AUTH_DELIVERY_UNAVAILABLE' } });
      expect(tx.userVerification.create).not.toHaveBeenCalled();
    });
  });

  describe('verifyAccount', () => {
    const make = (user: Record<string, unknown>, target = 'u@example.mg') => {
      const verification = { id: 'v1', userId: 'u1', channel: 'EMAIL', target };
      const tx = { userVerification: { update: vi.fn() }, user: { findUnique: vi.fn().mockResolvedValue(user), update: vi.fn() }, auditLog: { create: vi.fn() } };
      const prisma = { userVerification: { findFirst: vi.fn().mockResolvedValue(verification) }, $transaction: vi.fn((callback) => callback(tx)) };
      return { service: new AuthService(prisma as never, { get: vi.fn() } as never, { assertReady: vi.fn(), send: vi.fn() } as never), tx };
    };
    it('marks the e-mail verified without touching an active status', async () => {
      const { service, tx } = make({ status: 'ACTIVE', email: 'u@example.mg' });
      await service.verifyAccount('token');
      const data = tx.user.update.mock.calls[0][0].data;
      expect(data.emailVerifiedAt).toBeInstanceOf(Date);
      expect(data).not.toHaveProperty('status');
    });
    it('never reactivates a suspended account', async () => {
      const { service, tx } = make({ status: 'SUSPENDED', email: 'u@example.mg' });
      await service.verifyAccount('token');
      expect(tx.user.update.mock.calls[0][0].data).not.toHaveProperty('status');
    });
    it('refuses a link sent to an address the account no longer uses', async () => {
      const { service } = make({ status: 'ACTIVE', email: 'new@example.mg' });
      await expect(service.verifyAccount('token')).rejects.toMatchObject({ response: { code: 'AUTH_VERIFICATION_INVALID' } });
    });
  });
});
