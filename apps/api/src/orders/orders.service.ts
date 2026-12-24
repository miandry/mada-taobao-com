import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { CurrencyCode, FulfillmentType, OrderStatus, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service.js';
import { ShippingService, parseMode } from '../shipping/shipping.service.js';
import { toPlatform } from '../favorites/favorites.service.js';

const MAX_LINES = 50;
const MAX_QTY = 999;

function text(v: unknown, max: number, required = false): string | null {
  if (typeof v !== 'string' || v.trim() === '') {
    if (required) throw new BadRequestException('invalid_field');
    return null;
  }
  return v.trim().slice(0, max);
}
function httpUrl(v: unknown): string | null {
  const s = text(v, 2048);
  return s && /^https?:\/\//i.test(s) ? s : null;
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService, private readonly rates: ExchangeRatesService, private readonly shipping: ShippingService) {}

  async create(userId: string, body: unknown) {
    const raw = (body as { items?: unknown })?.items;
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) throw new BadRequestException('invalid_items');
    const rate = await this.rates.current();
    if (!rate) throw new ServiceUnavailableException('exchange_rate_unavailable');
    const rateValue = new Prisma.Decimal(rate.effectiveRate);

    const lines = raw.map((entry) => {
      const o = (entry ?? {}) as Record<string, unknown>;
      const price = Number(o.unitPriceCny);
      const qty = Math.floor(Number(o.quantity));
      if (!Number.isFinite(price) || price <= 0 || price >= 1e7) throw new BadRequestException('invalid_price');
      if (!Number.isFinite(qty) || qty < 1) throw new BadRequestException('invalid_quantity');
      const platform = toPlatform(o.platform);
      const externalId = text(o.externalProductId, 120, true)!;
      const unit = new Prisma.Decimal(price.toFixed(2));
      const quantity = Math.min(qty, MAX_QTY);
      const unitMga = unit.mul(rateValue).toDecimalPlaces(0);
      const sourceUrl = httpUrl(o.sourceUrl)
        ?? (platform === 'TAOBAO' ? `https://item.taobao.com/item.htm?id=${encodeURIComponent(externalId)}` : `https://detail.1688.com/offer/${encodeURIComponent(externalId)}.html`);
      return {
        platform, externalId, unit, quantity, unitMga, lineMga: unitMga.mul(quantity),
        title: text(o.title, 500, true)!, sku: text(o.skuLabel, 255), image: httpUrl(o.image), sourceUrl,
      };
    });

    const subtotalCny = lines.reduce((s, l) => s.add(l.unit.mul(l.quantity)), new Prisma.Decimal(0));
    const productsMga = lines.reduce((s, l) => s.add(l.lineMga), new Prisma.Decimal(0));
    const mode = parseMode((body as { transportMode?: unknown })?.transportMode);
    let shippingMga: Prisma.Decimal | null = null;
    if (mode) {
      const est = await this.shipping.estimate(raw.map((e) => ({ quantity: (e as { quantity?: unknown })?.quantity, categoryCode: (e as { categoryCode?: unknown })?.categoryCode, weightKg: (e as { weightKg?: unknown })?.weightKg, volumeM3: (e as { volumeM3?: unknown })?.volumeM3 })));
      const v = mode === 'SEA' ? est.sea.costMga : est.air.costMga;
      if (v === null) throw new ServiceUnavailableException('exchange_rate_unavailable');
      shippingMga = new Prisma.Decimal(v);
    }
    const totalMga = productsMga.add(shippingMga ?? 0);
    const phone = text((body as { contactPhone?: unknown })?.contactPhone, 32, true)!.replace(/[\s.-]/g, '');
    if (!/^(\+261|0)3[2-9]\d{7}$/.test(phone)) throw new BadRequestException('invalid_phone');
    const contact = { contactPhone: phone, contactName: text((body as { contactName?: unknown })?.contactName, 120) } as Prisma.InputJsonObject;
    const orderNumber = `MT-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const order = await this.prisma.$transaction(async (tx) => {
      await tx.currency.upsert({ where: { code: CurrencyCode.MGA }, update: {}, create: { code: CurrencyCode.MGA, name: 'Malagasy Ariary', symbol: 'Ar', decimalPlaces: 0 } });
      const created = await tx.order.create({
        data: {
          orderNumber, userId, status: OrderStatus.PENDING_QUOTE, fulfillmentType: FulfillmentType.DIRECT_PURCHASE,
          currencyCode: CurrencyCode.MGA, estimatedSubtotalCny: subtotalCny, estimatedTotalMga: totalMga,
          serviceFeeMga: new Prisma.Decimal(0), transportMode: mode, estimatedShippingMga: shippingMga, exchangeRateUsed: rateValue, deliveryAddressSnapshot: contact, placedAt: new Date(),
          items: {
            create: lines.map((l) => ({
              productTitleSnapshot: l.title, variantTitleSnapshot: l.sku, sourcePlatformSnapshot: l.platform,
              sourceUrlSnapshot: l.sourceUrl, imageUrlSnapshot: l.image, quantity: l.quantity,
              unitPriceCnySnapshot: l.unit, unitPriceMgaEstimate: l.unitMga, lineTotalMga: l.lineMga,
              variantAttributesSnapshot: { externalProductId: l.externalId },
            })),
          },
        },
        include: { items: true },
      });
      await tx.orderStatusHistory.create({ data: { orderId: created.id, toStatus: OrderStatus.PENDING_QUOTE, changedById: userId, reason: 'order_placed_from_mobile_cart' } });
      return created;
    });
    return this.serialize(order);
  }

  async list(userId: string) {
    const rows = await this.prisma.order.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50, include: { items: true } });
    return rows.map((r) => this.serialize(r));
  }

  private serialize(o: { id: string; orderNumber: string; status: string; estimatedSubtotalCny: Prisma.Decimal; estimatedTotalMga: Prisma.Decimal; estimatedShippingMga: Prisma.Decimal | null; transportMode: string | null; placedAt: Date | null; createdAt: Date; items: { productTitleSnapshot: string; quantity: number }[] }) {
    return {
      id: o.id, orderNumber: o.orderNumber, status: o.status,
      subtotalCny: o.estimatedSubtotalCny.toString(), transportMode: o.transportMode, shippingMga: o.estimatedShippingMga?.toString() ?? null, totalMga: o.estimatedTotalMga.toString(),
      placedAt: o.placedAt ?? o.createdAt, itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
      items: o.items.map((i) => ({ title: i.productTitleSnapshot, quantity: i.quantity })),
    };
  }
}
