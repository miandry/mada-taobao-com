import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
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

const PROOF_DIR = '/opt/mada-taobao/uploads/payment-proofs';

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
    let shipMeta: { confidence: string; needsReview: boolean; raw: Prisma.Decimal | null } | null = null;
    let shipCat: string | null = null;
    if (mode) {
      shipCat = raw.map((e) => (e as { categoryCode?: unknown })?.categoryCode).find((c): c is string => typeof c === 'string' && c.length > 0)?.slice(0, 60) ?? null;
      const est = await this.shipping.estimate(raw.map((e) => ({ quantity: (e as { quantity?: unknown })?.quantity, categoryCode: (e as { categoryCode?: unknown })?.categoryCode, weightKg: (e as { weightKg?: unknown })?.weightKg, volumeM3: (e as { volumeM3?: unknown })?.volumeM3, title: (e as { title?: unknown })?.title })));
      const v = mode === 'SEA' ? est.sea.costMga : est.air.costMga;
      if (v === null) throw new ServiceUnavailableException('exchange_rate_unavailable');
      shippingMga = new Prisma.Decimal(v);
      const rawV = mode === 'SEA' ? est.sea.rawMga : est.air.rawMga;
      shipMeta = { confidence: est.confidence, needsReview: est.needsReview, raw: rawV ? new Prisma.Decimal(rawV) : null };
    }
    const totalMga = productsMga.add(shippingMga ?? 0);
    const phone = text((body as { contactPhone?: unknown })?.contactPhone, 32, true)!.replace(/[\s.-]/g, '');
    if (!/^(\+261|0)3[2-9]\d{7}$/.test(phone)) throw new BadRequestException('invalid_phone');
    const contact = { contactPhone: phone, contactName: text((body as { contactName?: unknown })?.contactName, 120) } as Prisma.InputJsonObject;
    const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O/1/I/L: easy to type in a payment description
    const orderNumber = 'MT' + Array.from(randomBytes(6), (b) => ALPHABET[b % ALPHABET.length]).join('');

    const order = await this.prisma.$transaction(async (tx) => {
      await tx.currency.upsert({ where: { code: CurrencyCode.MGA }, update: {}, create: { code: CurrencyCode.MGA, name: 'Malagasy Ariary', symbol: 'Ar', decimalPlaces: 0 } });
      const created = await tx.order.create({
        data: {
          orderNumber, userId, status: OrderStatus.PENDING_QUOTE, fulfillmentType: FulfillmentType.DIRECT_PURCHASE,
          currencyCode: CurrencyCode.MGA, estimatedSubtotalCny: subtotalCny, estimatedTotalMga: totalMga,
          serviceFeeMga: new Prisma.Decimal(0), transportMode: mode, estimatedShippingMga: shippingMga, shippingConfidence: shipMeta?.confidence ?? null, shippingNeedsReview: shipMeta?.needsReview ?? false, shippingRawMga: shipMeta?.raw ?? null, shippingCategoryCode: shipCat, exchangeRateUsed: rateValue, deliveryAddressSnapshot: contact, placedAt: new Date(),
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
    const rows = await this.prisma.order.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50, include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } } });
    return rows.map((r) => this.serialize(r));
  }

  async get(userId: string | null, id: string) {
    const o = await this.prisma.order.findFirst({ where: { id, ...(userId ? { userId } : {}) }, include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } } });
    if (!o) throw new NotFoundException('Order not found');
    return this.serialize(o);
  }

  async submitProof(userId: string, id: string, body: unknown) {
    const b = (body ?? {}) as { reference?: unknown; method?: unknown; imageBase64?: unknown };
    const reference = typeof b.reference === 'string' ? b.reference.trim().slice(0, 80) : '';
    if (reference.length < 3) throw new BadRequestException('Reference code is required');
    const method = typeof b.method === 'string' ? b.method.trim().slice(0, 40) : null;
    if (typeof b.imageBase64 !== 'string') throw new BadRequestException('Payment screenshot is required');
    const raw = b.imageBase64.replace(/^data:image\/[a-z]+;base64,/, '');
    const buf = Buffer.from(raw, 'base64');
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50;
    if (!buf.length || buf.length > 1_500_000 || !(isJpg || isPng)) throw new BadRequestException('Invalid image (JPEG/PNG up to 1.5MB)');
    const o = await this.prisma.order.findFirst({ where: { id, userId } });
    if (!o) throw new NotFoundException('Order not found');
    const allowed: OrderStatus[] = [OrderStatus.PENDING_QUOTE, OrderStatus.QUOTED, OrderStatus.AWAITING_PAYMENT, OrderStatus.DRAFT];
    if (!allowed.includes(o.status)) throw new BadRequestException('Payment already submitted');
    const dir = PROOF_DIR;
    await mkdir(dir, { recursive: true });
    const path = join(dir, `${o.id}.img`);
    await writeFile(path, buf);
    await this.prisma.$transaction([
      this.prisma.order.update({ where: { id }, data: { status: OrderStatus.PAYMENT_SUBMITTED, paymentReference: reference, paymentMethodLabel: method, paymentProofPath: path, paymentSubmittedAt: new Date(), paymentRejectReason: null } }),
      this.prisma.orderStatusHistory.create({ data: { orderId: id, fromStatus: o.status, toStatus: OrderStatus.PAYMENT_SUBMITTED, changedById: userId, reason: `ref ${reference}` } }),
    ]);
    return this.get(userId, id);
  }

  async proofImage(userId: string | null, id: string) {
    const o = await this.prisma.order.findFirst({ where: { id, ...(userId ? { userId } : {}) } });
    if (!o?.paymentProofPath) throw new NotFoundException('No proof');
    const buf = await readFile(o.paymentProofPath);
    return { buf, type: buf[0] === 0x89 ? 'image/png' : 'image/jpeg' };
  }

  private customerOf(r: any) {
    const a: any = r.deliveryAddressSnapshot ?? {};
    const u: any = r.user ?? {};
    const pr: any = u.profile ?? {};
    const accName = pr.displayName || [pr.firstName, pr.lastName].filter(Boolean).join(' ') || undefined;
    return { ...a, fullName: a.fullName || a.name || accName, phone: a.phone || u.phone || undefined, email: a.email || u.email || undefined, accountPhone: u.phone || undefined, accountEmail: u.email || undefined };
  }

  async adminGet(id: string) {
    const r = await this.prisma.order.findUnique({ where: { id }, include: { items: true, user: { include: { profile: true } }, statusHistory: { orderBy: { createdAt: 'asc' } } } });
    if (!r) throw new NotFoundException('Order not found');
    return { ...this.serialize(r), customer: this.customerOf(r) };
  }

  async adminList(status?: string) {
    const where = status === 'pending' ? { status: OrderStatus.PAYMENT_SUBMITTED } : {};
    const rows = await this.prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100, include: { items: true, user: { include: { profile: true } }, statusHistory: { orderBy: { createdAt: 'asc' } } } });
    return rows.map((r) => ({ ...this.serialize(r), customer: this.customerOf(r) }));
  }

  async adminValidate(adminId: string, id: string) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Order not found');
    if (o.status !== OrderStatus.PAYMENT_SUBMITTED) throw new BadRequestException('No payment awaiting validation');
    await this.prisma.$transaction([
      this.prisma.order.update({ where: { id }, data: { status: OrderStatus.PURCHASING, paymentStatus: 'PAID', paidAt: new Date(), paymentRejectReason: null } }),
      this.prisma.orderStatusHistory.create({ data: { orderId: id, fromStatus: o.status, toStatus: OrderStatus.PURCHASING, changedById: adminId, reason: 'payment validated' } }),
    ]);
    return this.get(null, id);
  }

  async adminReject(adminId: string, id: string, reason: unknown) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Order not found');
    if (o.status !== OrderStatus.PAYMENT_SUBMITTED) throw new BadRequestException('No payment awaiting validation');
    const r = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 300) : 'Paiement non conforme';
    await this.prisma.$transaction([
      this.prisma.order.update({ where: { id }, data: { status: OrderStatus.AWAITING_PAYMENT, paymentRejectReason: r } }),
      this.prisma.orderStatusHistory.create({ data: { orderId: id, fromStatus: o.status, toStatus: OrderStatus.AWAITING_PAYMENT, changedById: adminId, reason: `rejected: ${r}` } }),
    ]);
    return this.get(null, id);
  }

  async adminSetStatus(adminId: string, id: string, status: unknown) {
    const steps: OrderStatus[] = [OrderStatus.PURCHASING, OrderStatus.SHIPPED_TO_MG, OrderStatus.AT_MG_WAREHOUSE, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED];
    const to = steps.find((x) => x === status);
    if (!to) throw new BadRequestException('Invalid status');
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Order not found');
    if (o.paymentStatus !== 'PAID') throw new BadRequestException('Payment not validated');
    await this.prisma.$transaction([
      this.prisma.order.update({ where: { id }, data: { status: to } }),
      this.prisma.orderStatusHistory.create({ data: { orderId: id, fromStatus: o.status, toStatus: to, changedById: adminId } }),
    ]);
    return this.get(null, id);
  }

  async adminSetShipping(adminId: string, id: string, body: { complementMga?: unknown; note?: unknown; reviewed?: unknown; realMga?: unknown }) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('order_not_found');
    const c = Number(body?.complementMga ?? 0);
    if (!Number.isFinite(c) || c < -100_000_000 || c > 100_000_000) throw new BadRequestException('invalid_complement');
    const newComp = new Prisma.Decimal(Math.round(c));
    const oldComp = o.shippingComplementMga ?? new Prisma.Decimal(0);
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) || null : null;
    let realMga: Prisma.Decimal | null | undefined;
    if (body?.realMga !== undefined) {
      if (body.realMga === null || body.realMga === '') realMga = null;
      else {
        const rv = Number(body.realMga);
        if (!Number.isFinite(rv) || rv < 0 || rv > 1_000_000_000) throw new BadRequestException('invalid_real_cost');
        realMga = new Prisma.Decimal(Math.round(rv));
      }
    }
    await this.prisma.order.update({ where: { id }, data: {
      ...(realMga !== undefined ? { shippingRealMga: realMga } : {}),
      shippingComplementMga: newComp, shippingNote: note, shippingNeedsReview: body?.reviewed === false ? true : false,
      estimatedTotalMga: o.estimatedTotalMga.add(newComp).sub(oldComp),
    } });
    void adminId;
    return this.get(null, id);
  }

  private serialize(o: { id: string; orderNumber: string; status: string; paymentStatus?: string; paymentReference?: string | null; paymentMethodLabel?: string | null; paymentSubmittedAt?: Date | null; paymentRejectReason?: string | null; paymentProofPath?: string | null; statusHistory?: { toStatus: string; createdAt: Date }[]; estimatedSubtotalCny: Prisma.Decimal; estimatedTotalMga: Prisma.Decimal; estimatedShippingMga: Prisma.Decimal | null; transportMode: string | null; shippingConfidence?: string | null; shippingNeedsReview?: boolean; shippingRawMga?: Prisma.Decimal | null; shippingComplementMga?: Prisma.Decimal | null; shippingNote?: string | null; shippingRealMga?: Prisma.Decimal | null; placedAt: Date | null; createdAt: Date; items: { productTitleSnapshot: string; quantity: number; imageUrlSnapshot?: string | null; sourcePlatformSnapshot: string; sourceUrlSnapshot: string; variantTitleSnapshot?: string | null; variantAttributesSnapshot?: unknown; unitPriceCnySnapshot: Prisma.Decimal; unitPriceMgaEstimate: Prisma.Decimal }[] }) {
    return {
      id: o.id, orderNumber: o.orderNumber, status: o.status,
      paymentStatus: o.paymentStatus ?? null, paymentReference: o.paymentReference ?? null, paymentMethod: o.paymentMethodLabel ?? null,
      paymentSubmittedAt: o.paymentSubmittedAt ?? null, paymentRejectReason: o.paymentRejectReason ?? null, hasProof: !!o.paymentProofPath,
      history: (o.statusHistory ?? []).map((h) => ({ status: h.toStatus, at: h.createdAt })),
      subtotalCny: o.estimatedSubtotalCny.toString(), transportMode: o.transportMode, shippingMga: o.estimatedShippingMga?.toString() ?? null, shippingConfidence: o.shippingConfidence ?? null, shippingNeedsReview: o.shippingNeedsReview ?? false, shippingRawMga: o.shippingRawMga?.toString() ?? null, shippingComplementMga: o.shippingComplementMga?.toString() ?? null, shippingNote: o.shippingNote ?? null, shippingRealMga: o.shippingRealMga?.toString() ?? null, totalMga: o.estimatedTotalMga.toString(),
      placedAt: o.placedAt ?? o.createdAt, itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
      items: o.items.map((i) => ({ title: i.productTitleSnapshot, quantity: i.quantity, image: i.imageUrlSnapshot ?? null, platform: i.sourcePlatformSnapshot, sourceUrl: i.sourceUrlSnapshot, sku: i.variantTitleSnapshot ?? null, externalProductId: ((i.variantAttributesSnapshot as { externalProductId?: string } | null)?.externalProductId) ?? null, unitPriceCny: i.unitPriceCnySnapshot.toString(), unitPriceMga: i.unitPriceMgaEstimate.toString() })),
    };
  }
}
