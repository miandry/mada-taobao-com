import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const PLATFORMS = ['TAOBAO', 'ALIBABA_1688'] as const;
type Platform = (typeof PLATFORMS)[number];

export function toPlatform(value: unknown): Platform {
  const v = String(value ?? '').trim().toUpperCase();
  if (v === '1688' || v === 'ALIBABA_1688') return 'ALIBABA_1688';
  if (v === 'TAOBAO') return 'TAOBAO';
  throw new BadRequestException('invalid_platform');
}

function str(value: unknown, max: number, required = false): string | null {
  if (typeof value !== 'string' || value.trim() === '') {
    if (required) throw new BadRequestException('invalid_field');
    return null;
  }
  return value.trim().slice(0, max);
}

function money(value: unknown): string | null {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? n.toFixed(2) : null;
}

function url(value: unknown): string | null {
  const s = str(value, 2048);
  return s && /^https?:\/\//i.test(s) ? s : null;
}

@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}

  private normalize(raw: unknown) {
    const o = (raw ?? {}) as Record<string, unknown>;
    return {
      platform: toPlatform(o.platform),
      externalProductId: str(o.externalProductId, 120, true)!,
      title: str(o.title, 500, true)!,
      priceCny: money(o.priceCny),
      imageUrl: url(o.imageUrl),
      sourceUrl: url(o.sourceUrl),
    };
  }

  async list(userId: string) {
    const rows = await this.prisma.savedProduct.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 500 });
    return rows.map((r) => ({
      platform: r.platform,
      externalProductId: r.externalProductId,
      title: r.title,
      priceCny: r.priceCny ? Number(r.priceCny) : null,
      imageUrl: r.imageUrl,
      sourceUrl: r.sourceUrl,
      createdAt: r.createdAt,
    }));
  }

  async add(userId: string, raw: unknown) {
    const d = this.normalize(raw);
    await this.prisma.savedProduct.upsert({
      where: { userId_platform_externalProductId: { userId, platform: d.platform, externalProductId: d.externalProductId } },
      create: { userId, ...d },
      update: { title: d.title, priceCny: d.priceCny, imageUrl: d.imageUrl, sourceUrl: d.sourceUrl },
    });
  }

  async sync(userId: string, items: unknown) {
    if (!Array.isArray(items) || items.length > 200) throw new BadRequestException('invalid_items');
    for (const item of items) {
      try { await this.add(userId, item); } catch { /* skip invalid entry */ }
    }
  }

  async remove(userId: string, platformRaw: string, externalProductId: string) {
    await this.prisma.savedProduct.deleteMany({ where: { userId, platform: toPlatform(platformRaw), externalProductId } });
  }

  /** Records products returned by a client search so the cron can import them. */
  async capture(body: unknown) {
    const o = (body ?? {}) as Record<string, unknown>;
    const keyword = str(o.keyword, 300, true)!;
    const platform = toPlatform(o.platform);
    const items = Array.isArray(o.items) ? o.items.slice(0, 60) : [];
    const data = [];
    for (const raw of items) {
      const it = (raw ?? {}) as Record<string, unknown>;
      const externalProductId = str(it.externalProductId, 120);
      const title = str(it.title, 500);
      const sourceUrl = url(it.sourceUrl);
      const images = (Array.isArray(it.imageUrls) ? it.imageUrls : []).map(url).filter((u): u is string => !!u && u.startsWith('https://')).slice(0, 8);
      if (!externalProductId || !title || !sourceUrl || images.length === 0) continue;
      data.push({ keyword, platform, externalProductId, title, priceCny: money(it.priceCny) ?? '0.00', imageUrls: images, sourceUrl });
    }
    if (data.length === 0) return 0;
    const res = await this.prisma.searchCapture.createMany({ data, skipDuplicates: true });
    return res.count;
  }

  async listSaved(page: number, pageSize: number, search?: string) {
    const take = Math.min(Math.max(pageSize, 1), 60);
    const skip = (Math.max(page, 1) - 1) * take;
    const q = search?.trim().slice(0, 100);
    const where: any = { sku: { startsWith: 'MT-' }, deletedAt: null };
    if (q) {
      where.OR = [
        { translations: { some: { title: { contains: q, mode: 'insensitive' } } } },
        { sources: { some: { rawTitleZh: { contains: q, mode: 'insensitive' } } } },
      ];
    }
    const [total, rows] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where, orderBy: { createdAt: 'desc' }, skip, take,
        include: {
          translations: true,
          sources: { take: 1 },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
        },
      }),
    ]);
    const items = rows.map((p: any) => {
      const src = p.sources[0];
      const tr = p.translations.find((t: any) => t.locale === 'ZH') ?? p.translations[0];
      return {
        id: p.id, sku: p.sku,
        title: tr?.title ?? src?.rawTitleZh ?? p.sku,
        priceCny: p.basePriceCny.toString(),
        sourcePlatform: p.sourcePlatform,
        externalProductId: src?.externalProductId ?? null,
        sourceUrl: src?.sourceUrl ?? null,
        image: p.images[0] ? { storageUrl: p.images[0].storageUrl } : null,
      };
    });
    return { items, pagination: { page: Math.max(page, 1), pageSize: take, total, pageCount: Math.ceil(total / take) } };
  }
}
