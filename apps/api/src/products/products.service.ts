import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Locale, ProductCurationStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { getRequestContext } from '../common/request-context.js';
import type { ProductQueryDto } from './products.dto.js';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private publicWhere(query?: ProductQueryDto) {
    const locale = getRequestContext().locale === 'mg' ? Locale.MG : Locale.FR;
    return {
      isActive: true, deletedAt: null, curationStatus: ProductCurationStatus.VERIFIED,
      OR: [{ supplierId: null }, { supplier: { is: { isBlacklisted: false } } }],
      translations: { some: { locale: { in: [locale, Locale.FR] } } },
      ...(query?.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query?.sourcePlatform ? { sourcePlatform: query.sourcePlatform } : {}),
      ...(query?.availability ? { availabilityStatus: query.availability } : {}),
      ...(query?.search ? { translations: { some: { locale: { in: [locale, Locale.FR] }, title: { contains: query.search, mode: 'insensitive' as const } } } } : {}),
    };
  }

  async list(query: ProductQueryDto) {
    const locale = getRequestContext().locale === 'mg' ? Locale.MG : Locale.FR;
    const where = this.publicWhere(query);
    const [products, total] = await Promise.all([
      this.prisma.product.findMany({ where, skip: (query.page - 1) * query.pageSize, take: query.pageSize,
        orderBy: query.sortBy === 'price' ? { basePriceCny: query.sortOrder } : { createdAt: query.sortOrder },
        include: { translations: { where: { locale: { in: [locale, Locale.FR] } }, select: { locale: true, title: true, description: true, slug: true } },
          images: { where: { isPrimary: true }, take: 1, select: { storageUrl: true, altText: true } },
          category: { select: { id: true, slug: true, nameFr: true, nameMg: true } } } }),
      this.prisma.product.count({ where }),
    ]);
    const items = products.map((product) => {
      const translation = product.translations.find((item) => item.locale === locale) ?? product.translations.find((item) => item.locale === Locale.FR)!;
      return { id: product.id, sku: product.sku, title: translation.title, description: translation.description,
        locale: translation.locale === Locale.MG ? 'mg' : 'fr', sourcePlatform: product.sourcePlatform,
        priceCny: product.basePriceCny.toString(), availability: product.availabilityStatus,
        estimatedWeightGrams: product.estimatedWeightGrams, minOrderQuantity: product.minOrderQuantity,
        image: product.images[0] ?? null,
        category: product.category ? { id: product.category.id, slug: product.category.slug,
          name: locale === Locale.MG ? product.category.nameMg : product.category.nameFr } : null };
    });
    return { items, pagination: { page: query.page, pageSize: query.pageSize, total, pageCount: Math.ceil(total / query.pageSize) } };
  }

  async findPublic(id: string) {
    const locale = getRequestContext().locale === 'mg' ? Locale.MG : Locale.FR;
    const product = await this.prisma.product.findFirst({ where: { id, ...this.publicWhere() }, include: {
      translations: { where: { locale: { in: [locale, Locale.FR, Locale.ZH] } } },
      supplier: { select: { id: true, name: true, platform: true, shopUrl: true, location: true, rating: true, isVerified: true } },
      images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], select: { storageUrl: true, altText: true, isPrimary: true } },
      variants: { where: { isAvailable: true }, orderBy: { createdAt: 'asc' }, select: { id: true, sku: true,
        sourceSkuId: true, titleZh: true, titleFr: true, titleMg: true, priceCny: true, stockQuantity: true,
        weightGrams: true, attributesSummary: true } },
      category: { select: { id: true, slug: true, nameFr: true, nameMg: true } },
      sources: { select: { platform: true, externalProductId: true, rawTitleZh: true, sourceUrl: true, lastSyncedAt: true } },
    } });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND' });
    const original = product.translations.find((item) => item.locale === Locale.ZH);
    const translation = product.translations.find((item) => item.locale === locale) ?? product.translations.find((item) => item.locale === Locale.FR)!;
    return { id: product.id, sku: product.sku, title: translation.title, description: translation.description,
      locale: translation.locale === Locale.MG ? 'mg' : 'fr', originalContent: original ? { titleZh: original.title, descriptionZh: original.description } : null,
      sourcePlatform: product.sourcePlatform, priceCny: product.basePriceCny.toString(), availability: product.availabilityStatus,
      estimatedWeightGrams: product.estimatedWeightGrams, estimatedVolumeCm3: product.estimatedVolumeCm3,
      minOrderQuantity: product.minOrderQuantity, supplier: product.supplier, images: product.images,
      variants: product.variants.map((variant) => ({ id: variant.id, sku: variant.sku, sourceSkuId: variant.sourceSkuId,
        title: locale === Locale.MG ? variant.titleMg ?? variant.titleFr ?? variant.titleZh : variant.titleFr ?? variant.titleZh,
        priceCny: variant.priceCny.toString(), stockQuantity: variant.stockQuantity,
        weightGrams: variant.weightGrams, attributes: variant.attributesSummary })),
      category: product.category ? { id: product.category.id, slug: product.category.slug,
        name: locale === Locale.MG ? product.category.nameMg : product.category.nameFr } : null,
      sources: product.sources.map((source) => ({ platform: source.platform, externalProductId: source.externalProductId,
        originalTitleZh: source.rawTitleZh, sourceUrl: source.sourceUrl, lastCheckedAt: source.lastSyncedAt })) };
  }

  async setCurationStatus(actorId: string, productId: string, status: 'PENDING_REVIEW' | 'VERIFIED' | 'ARCHIVED') {
    const product = await this.prisma.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND' });
    if (status === 'VERIFIED') {
      const reviewed = await this.prisma.productTranslation.count({ where: { productId, locale: { in: [Locale.FR, Locale.MG] }, isVerified: true } });
      if (reviewed !== 2) throw new BadRequestException({ code: 'PRODUCT_TRANSLATIONS_UNVERIFIED' });
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({ where: { id: productId }, data: {
        curationStatus: status, isActive: status === 'VERIFIED',
        verifiedById: status === 'VERIFIED' ? actorId : null, verifiedAt: status === 'VERIFIED' ? new Date() : null,
      }, select: { id: true, sku: true, curationStatus: true, isActive: true, verifiedAt: true } });
      await tx.auditLog.create({ data: { actorId, action: `PRODUCT_CURATION_${status}`, entityType: 'Product', entityId: productId, afterState: { status } } });
      return updated;
    });
  }

  async reviewTranslation(actorId: string, productId: string, locale: 'fr' | 'mg', data: { title: string; description?: string }) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
    if (!product) throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND' });
    const language = locale === 'mg' ? Locale.MG : Locale.FR;
    return this.prisma.$transaction(async (tx) => {
      const translation = await tx.productTranslation.upsert({ where: { productId_locale: { productId, locale: language } },
        create: { productId, locale: language, title: data.title, description: data.description, isMachineTranslated: false, isVerified: true },
        update: { title: data.title, description: data.description, isMachineTranslated: false, isVerified: true },
        select: { id: true, productId: true, locale: true, title: true, description: true, isMachineTranslated: true, isVerified: true } });
      await tx.auditLog.create({ data: { actorId, action: 'PRODUCT_TRANSLATION_REVIEWED', entityType: 'ProductTranslation', entityId: translation.id,
        afterState: { productId, locale: language } } });
      return translation;
    });
  }
}
