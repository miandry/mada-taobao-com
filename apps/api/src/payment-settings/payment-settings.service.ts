import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export const PAYMENT_METHODS = ['MVOLA', 'ORANGE_MONEY', 'CARD'] as const;
type Input = { enabled?: unknown; phone?: unknown; accountName?: unknown; instructions?: unknown };

@Injectable()
export class PaymentSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.paymentSetting.findMany();
    return PAYMENT_METHODS.map((m) => {
      const r = rows.find((x) => x.method === m);
      return { method: m, enabled: r?.enabled ?? true, phone: r?.phone ?? '', accountName: r?.accountName ?? '', instructions: r?.instructions ?? '' };
    });
  }

  async update(items: unknown) {
    if (!Array.isArray(items)) throw new BadRequestException('invalid_payload');
    for (const raw of items as (Input & { method?: string })[]) {
      if (!raw || !PAYMENT_METHODS.includes(raw.method as never)) throw new BadRequestException('invalid_method');
      const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
      const data = { enabled: raw.enabled !== false, phone: str(raw.phone, 40), accountName: str(raw.accountName, 120), instructions: str(raw.instructions, 500) };
      await this.prisma.paymentSetting.upsert({ where: { method: raw.method as string }, update: data, create: { method: raw.method as string, ...data } });
    }
    return this.list();
  }
}
