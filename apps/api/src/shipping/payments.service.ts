import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { CurrencyCode, PaymentMethod } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const METHODS: Record<string, { method: PaymentMethod; provider: string }> = {
  MVOLA: { method: PaymentMethod.MVOLA, provider: 'MVola' },
  ORANGE_MONEY: { method: PaymentMethod.ORANGE_MONEY, provider: 'Orange Money' },
  CARD: { method: PaymentMethod.CARD, provider: 'Visa' },
};

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Records a payment attempt (PENDING). No real debit: merchant gateway credentials are not configured yet. */
  async start(userId: string, body: Record<string, unknown>) {
    const m = METHODS[String(body.method)];
    if (!m) throw new BadRequestException('invalid_payment_method');
    const orderId = typeof body.orderId === 'string' ? body.orderId : '';
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new BadRequestException('invalid_order');
    const order = await this.prisma.order.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new NotFoundException('order_not_found');
    const key = `${orderId}:${m.method}`;
    const existing = await this.prisma.payment.findUnique({ where: { idempotencyKey: key } });
    const p = existing ?? await this.prisma.payment.create({
      data: {
        orderId, userId, paymentReference: `PAY-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`,
        idempotencyKey: key, method: m.method, provider: m.provider, currencyCode: CurrencyCode.MGA,
        amountExpected: order.estimatedTotalMga, expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
      },
    });
    return { paymentReference: p.paymentReference, method: p.method, provider: p.provider, status: p.status, amount: p.amountExpected.toString(), gatewayConfigured: false };
  }
}
