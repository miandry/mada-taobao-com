import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  it('throws when DATABASE_URL is missing', () => {
    delete process.env.DATABASE_URL;
    const configService = { get: vi.fn().mockReturnValue(undefined) } as unknown as ConfigService;

    expect(() => new PrismaService(configService)).toThrow(
      /DATABASE_URL environment variable is not defined/,
    );
  });

  it('throws when DATABASE_URL is blank', () => {
    process.env.DATABASE_URL = '   ';
    const configService = { get: vi.fn().mockReturnValue('   ') } as unknown as ConfigService;

    expect(() => new PrismaService(configService)).toThrow(
      /DATABASE_URL environment variable is not defined/,
    );
  });

  it('connects and verifies database connectivity on module init', async () => {
    const configService = {
      get: vi
        .fn()
        .mockReturnValue('postgresql://user:pass@localhost:5432/db?schema=public'),
    } as unknown as ConfigService;

    const service = new PrismaService(configService);
    const connectSpy = vi.spyOn(service, '$connect').mockResolvedValue();
    const queryRawSpy = vi.spyOn(service, '$queryRaw').mockResolvedValue([1]);

    await service.onModuleInit();

    expect(connectSpy).toHaveBeenCalledOnce();
    expect(queryRawSpy).toHaveBeenCalledOnce();
  });

  it('sanitizes connection credentials when connection fails', async () => {
    const configService = {
      get: vi
        .fn()
        .mockReturnValue('postgresql://user:supersecret@localhost:5432/db'),
    } as unknown as ConfigService;

    const service = new PrismaService(configService);
    vi.spyOn(service, '$connect').mockRejectedValue(
      new Error('Failed for postgresql://user:supersecret@localhost:5432/db'),
    );

    await expect(service.onModuleInit()).rejects.toThrow(
      'Database connection failed: Failed for postgresql://***:***@localhost:5432/db',
    );
  });

  it('disconnects cleanly on module destroy', async () => {
    const configService = {
      get: vi
        .fn()
        .mockReturnValue('postgresql://user:pass@localhost:5432/db?schema=public'),
    } as unknown as ConfigService;

    const service = new PrismaService(configService);
    const disconnectSpy = vi.spyOn(service, '$disconnect').mockResolvedValue();

    await service.onModuleDestroy();

    expect(disconnectSpy).toHaveBeenCalledOnce();
  });
});
