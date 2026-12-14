import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  it('stores an Argon2id hash and never returns a verification token on registration', async () => {
    const user = { id: 'user-1' };
    const tx = {
      user: { create: vi.fn().mockResolvedValue(user) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      userVerification: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: vi.fn((callback) => callback(tx)) };
    const config = { get: vi.fn().mockReturnValue('https://app.example.mg') };
    const messages = { assertReady: vi.fn(), send: vi.fn().mockResolvedValue(undefined) };
    const service = new AuthService(prisma as never, config as never, messages as never);

    const result = await service.register({ email: '  USER@example.mg ', password: 'long-secure-passphrase', locale: 'mg' });

    expect(result).toEqual({ userId: user.id });
    expect(tx.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: 'user@example.mg', passwordHash: expect.stringMatching(/^\$argon2id\$/) }) }));
    expect(result).not.toHaveProperty('token');
    expect(messages.send).toHaveBeenCalledWith('EMAIL', 'user@example.mg', 'mg', 'account-verification', expect.stringMatching(/verify-account#token=/));
  });
});
