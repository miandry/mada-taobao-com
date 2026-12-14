import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';

function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : 'Unknown database error';
  return raw.replace(
    /(postgres(?:ql)?:\/\/)([^:@\s]+)(?::([^@\s]*))?@/gi,
    '$1***:***@',
  );
}

/**
 * NestJS service wrapping Prisma 7 PrismaClient with the PostgreSQL driver adapter.
 * Manages database lifecycle (connect on module init, disconnect on module destroy).
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor(@Optional() configService?: ConfigService) {
    const connectionString =
      configService?.get<string>('DATABASE_URL') ?? process.env.DATABASE_URL;

    if (!connectionString || connectionString.trim().length === 0) {
      throw new Error(
        'DATABASE_URL environment variable is not defined. Please configure it in your environment or .env file.',
      );
    }

    const adapter = new PrismaPg({ connectionString });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      await this.$queryRaw`SELECT 1`;
      this.logger.log('Connected to PostgreSQL database');
    } catch (error) {
      const safeMessage = sanitizeErrorMessage(error);
      this.logger.error(`Failed to connect to PostgreSQL database: ${safeMessage}`);
      throw new Error(`Database connection failed: ${safeMessage}`, {
        cause: error,
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.$disconnect();
      this.logger.log('Disconnected from PostgreSQL database');
    } catch (error) {
      const safeMessage = sanitizeErrorMessage(error);
      this.logger.error(
        `Failed to disconnect cleanly from PostgreSQL database: ${safeMessage}`,
      );
      throw error;
    }
  }
}
