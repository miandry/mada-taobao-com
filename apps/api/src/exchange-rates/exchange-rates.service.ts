import { Injectable } from '@nestjs/common';
import { CurrencyCode, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ExchangeRatesService {
  constructor(private readonly prisma: PrismaService) {}

  async current() {
    const now = new Date();
    const row = await this.prisma.exchangeRate.findFirst({
      where: { baseCurrency: CurrencyCode.CNY, quoteCurrency: CurrencyCode.MGA, effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
      orderBy: { effectiveFrom: 'desc' },
    });
    return row ? this.serialize(row) : null;
  }

  async history() {
    const rows = await this.prisma.exchangeRate.findMany({
      where: { baseCurrency: CurrencyCode.CNY, quoteCurrency: CurrencyCode.MGA },
      orderBy: { effectiveFrom: 'desc' }, take: 20,
    });
    return rows.map((row) => this.serialize(row));
  }

  async setCurrent(userId: string, rate: number) {
    const now = new Date();
    const value = new Prisma.Decimal(rate.toFixed(8));
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.currency.upsert({ where: { code: CurrencyCode.CNY }, update: {}, create: { code: CurrencyCode.CNY, name: 'Chinese Yuan', symbol: '¥', decimalPlaces: 2 } });
      await tx.currency.upsert({ where: { code: CurrencyCode.MGA }, update: {}, create: { code: CurrencyCode.MGA, name: 'Malagasy Ariary', symbol: 'Ar', decimalPlaces: 0 } });
      const previous = await tx.exchangeRate.findFirst({ where: { baseCurrency: CurrencyCode.CNY, quoteCurrency: CurrencyCode.MGA, effectiveTo: null }, orderBy: { effectiveFrom: 'desc' } });
      await tx.exchangeRate.updateMany({ where: { baseCurrency: CurrencyCode.CNY, quoteCurrency: CurrencyCode.MGA, effectiveTo: null }, data: { effectiveTo: now } });
      const created = await tx.exchangeRate.create({ data: {
        baseCurrency: CurrencyCode.CNY, quoteCurrency: CurrencyCode.MGA, rate: value,
        spreadPercentage: new Prisma.Decimal(0), effectiveRate: value,
        source: 'ADMIN', effectiveFrom: now, createdById: userId,
      } });
      await tx.auditLog.create({ data: {
        actorId: userId, action: 'EXCHANGE_RATE_UPDATED', entityType: 'ExchangeRate', entityId: created.id,
        beforeState: previous ? { rate: previous.rate.toString(), effectiveRate: previous.effectiveRate.toString() } : undefined,
        afterState: { baseCurrency: CurrencyCode.CNY, quoteCurrency: CurrencyCode.MGA, rate: value.toString(), effectiveRate: value.toString() },
      } });
      return created;
    });
    return this.serialize(row);
  }

  private serialize(row: { id: string; baseCurrency: CurrencyCode; quoteCurrency: CurrencyCode; rate: Prisma.Decimal; effectiveRate: Prisma.Decimal; source: string; effectiveFrom: Date; effectiveTo: Date | null; createdAt: Date }) {
    return { id: row.id, baseCurrency: row.baseCurrency, quoteCurrency: row.quoteCurrency, rate: row.rate.toString(), effectiveRate: row.effectiveRate.toString(), source: row.source, effectiveFrom: row.effectiveFrom, effectiveTo: row.effectiveTo, createdAt: row.createdAt };
  }
}
