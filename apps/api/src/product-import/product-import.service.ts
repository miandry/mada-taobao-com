import { createHash } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ImportMethod, ImportStatus, Locale, Prisma, ProductAvailability, ProductCurationStatus, type RoleType } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateProductImportDto, ProductImportQueryDto } from './product-import.dto.js';
import { parseProductSource } from './source-url.js';

type TranslationData = { title: string; description?: string; isMachineTranslated: boolean };
type ProviderVariant = { sourceSkuId: string; titleZh?: string; titleFr?: string; titleMg?: string; priceCny: string; stockQuantity?: number; weightGrams?: number; attributes?: Record<string, unknown> };
type ProviderImage = { sourceUrl?: string; storageUrl: string; altText?: string };
interface ProviderProduct {
  titleZh: string; descriptionZh?: string; priceCny: string; availability: ProductAvailability;
  minOrderQuantity: number; estimatedWeightGrams?: number; estimatedVolumeCm3?: number;
  translations: { fr: TranslationData; mg: TranslationData };
  supplier?: { externalSupplierId?: string; name: string; shopUrl?: string; rating?: string; location?: string };
  images: ProviderImage[]; variants: ProviderVariant[];
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const optionalText = (value: unknown, max: number): string | undefined => typeof value === 'string' && value.length <= max ? value : undefined;
function requiredText(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) throw new Error(`invalid_${label}`);
  return value.trim();
}
function money(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) throw new Error('invalid_money');
  const [whole, fraction = ''] = value.split('.');
  if (BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2)) <= 0n) throw new Error('invalid_money');
  return value;
}
function rating(value: unknown): string {
  if (typeof value !== 'string' || !/^\d(?:\.\d{1,2})?$/.test(value)) throw new Error('invalid_rating');
  const [whole, fraction = ''] = value.split('.');
  const hundredths = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (hundredths > 500n) throw new Error('invalid_rating');
  return value;
}
function safeHttpsUrl(value: unknown, required = false): string | undefined {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string') throw new Error('invalid_url');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('invalid_url');
  return url.toString();
}
function integer(value: unknown, fallback?: number): number | undefined {
  if (value === undefined && fallback !== undefined) return fallback;
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw new Error('invalid_integer');
  return value as number;
}
function translation(value: unknown): TranslationData {
  if (!record(value)) throw new Error('invalid_translation');
  return { title: requiredText(value.title, 'translated_title', 500),
    description: optionalText(value.description, 20_000), isMachineTranslated: typeof value.isMachineTranslated === 'boolean' ? value.isMachineTranslated : true };
}
function parseProviderProduct(value: unknown): ProviderProduct {
  if (!record(value) || !record(value.translations)) throw new Error('invalid_product');
  const availability = value.availability;
  if (!Object.values(ProductAvailability).includes(availability as ProductAvailability)) throw new Error('invalid_availability');
  const supplier = value.supplier;
  let parsedSupplier: ProviderProduct['supplier'];
  if (supplier !== undefined && supplier !== null) {
    if (!record(supplier)) throw new Error('invalid_supplier');
    parsedSupplier = { externalSupplierId: optionalText(supplier.externalSupplierId, 120),
      name: requiredText(supplier.name, 'supplier_name', 200), shopUrl: safeHttpsUrl(supplier.shopUrl),
      rating: supplier.rating === undefined ? undefined : rating(supplier.rating), location: optionalText(supplier.location, 150) };
  }
  const rawImages = value.images ?? [];
  const rawVariants = value.variants ?? [];
  if (!Array.isArray(rawImages) || rawImages.length > 30 || !Array.isArray(rawVariants) || rawVariants.length > 100) throw new Error('invalid_nested_items');
  const images = rawImages.map((item): ProviderImage => {
    if (!record(item)) throw new Error('invalid_image');
    return { sourceUrl: safeHttpsUrl(item.sourceUrl), storageUrl: safeHttpsUrl(item.storageUrl, true)!, altText: optionalText(item.altText, 255) };
  });
  const variants = rawVariants.map((item, index): ProviderVariant => {
    if (!record(item)) throw new Error('invalid_variant');
    const attrs = item.attributes;
    if (attrs !== undefined && (!record(attrs) || JSON.stringify(attrs).length > 10_000)) throw new Error('invalid_attributes');
    return { sourceSkuId: requiredText(item.sourceSkuId ?? `variant-${index + 1}`, 'source_sku', 120),
      titleZh: optionalText(item.titleZh, 255), titleFr: optionalText(item.titleFr, 255), titleMg: optionalText(item.titleMg, 255),
      priceCny: money(item.priceCny), stockQuantity: integer(item.stockQuantity), weightGrams: integer(item.weightGrams),
      attributes: attrs as Record<string, unknown> | undefined };
  });
  const minOrderQuantity = integer(value.minOrderQuantity, 1)!;
  if (minOrderQuantity < 1) throw new Error('invalid_minimum_quantity');
  return { titleZh: requiredText(value.titleZh, 'original_title', 500), descriptionZh: optionalText(value.descriptionZh, 20_000),
    priceCny: money(value.priceCny), availability: availability as ProductAvailability, minOrderQuantity,
    estimatedWeightGrams: integer(value.estimatedWeightGrams), estimatedVolumeCm3: integer(value.estimatedVolumeCm3),
    translations: { fr: translation(value.translations.fr), mg: translation(value.translations.mg) },
    supplier: parsedSupplier, images, variants };
}

const staffRoles: RoleType[] = ['ADMIN', 'SUPER_ADMIN', 'PURCHASING_AGENT'];
const digest = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 24).toUpperCase();

@Injectable()
export class ProductImportService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async create(userId: string, dto: CreateProductImportDto) {
    const source = parseProductSource(dto.sourceUrl);
    const job = await this.prisma.productImport.create({ data: { requestedById: userId, platform: source.platform,
      sourceUrl: source.sourceUrl, externalProductId: source.externalProductId, importMethod: ImportMethod.PARTNER_API,
      status: ImportStatus.PENDING }, select: { id: true, status: true, platform: true, sourceUrl: true, createdAt: true } });
    const endpoint = this.config.get<string>('PRODUCT_IMPORT_PROVIDER_URL');
    const apiToken = this.config.get<string>('PRODUCT_IMPORT_PROVIDER_TOKEN');
    if (!endpoint || !apiToken) return this.fail(job.id, 'PRODUCT_PROVIDER_UNAVAILABLE');
    let endpointUrl: URL;
    try {
      endpointUrl = new URL(endpoint);
      const local = endpointUrl.hostname === 'localhost' || endpointUrl.hostname === '127.0.0.1';
      if (endpointUrl.username || endpointUrl.password || (!local && endpointUrl.protocol !== 'https:') || (local && !['http:', 'https:'].includes(endpointUrl.protocol))) throw new Error('invalid_provider_url');
    } catch { return this.fail(job.id, 'PRODUCT_PROVIDER_UNAVAILABLE'); }

    try {
      const response = await fetch(endpointUrl, { method: 'POST', headers: { authorization: `Bearer ${apiToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ platform: source.platform, sourceUrl: source.sourceUrl, externalProductId: source.externalProductId }),
        signal: AbortSignal.timeout(12_000) });
      if (!response.ok) return this.fail(job.id, 'PRODUCT_PROVIDER_UNAVAILABLE');
      const declaredLength = Number(response.headers.get('content-length') ?? 0);
      if (declaredLength > 2_000_000) return this.fail(job.id, 'PRODUCT_PROVIDER_UNAVAILABLE');
      const responseBody = await response.text();
      if (responseBody.length > 2_000_000) return this.fail(job.id, 'PRODUCT_PROVIDER_UNAVAILABLE');
      const parsed: unknown = JSON.parse(responseBody);
      const payload = parseProviderProduct(parsed);
      const result = await this.persistProduct(job.id, userId, source, payload);
      return result;
    } catch {
      return this.fail(job.id, 'PRODUCT_IMPORT_FAILED');
    }
  }

  private async fail(jobId: string, code: string) {
    const job = await this.prisma.productImport.update({ where: { id: jobId }, data: { status: ImportStatus.FAILED, errorMessage: code },
      select: { id: true, status: true, platform: true, sourceUrl: true, productId: true, errorMessage: true, createdAt: true } });
    return { ...job, errorCode: code };
  }

  private async persistProduct(jobId: string, userId: string, source: ReturnType<typeof parseProductSource>, item: ProviderProduct) {
    const safeSnapshot = { titleZh: item.titleZh, priceCny: item.priceCny, availability: item.availability,
      translationLocales: ['fr', 'mg'], supplier: item.supplier ? { name: item.supplier.name } : null,
      images: item.images.length, variants: item.variants.length };
    return this.prisma.$transaction(async (tx) => {
      let supplierId: string | null = null;
      if (item.supplier) {
        const supplierData = { name: item.supplier.name, shopUrl: item.supplier.shopUrl, rating: item.supplier.rating, location: item.supplier.location };
        const supplier = item.supplier.externalSupplierId
          ? await tx.supplier.upsert({ where: { platform_externalSupplierId: { platform: source.platform, externalSupplierId: item.supplier.externalSupplierId } },
            create: { ...supplierData, platform: source.platform, externalSupplierId: item.supplier.externalSupplierId }, update: supplierData, select: { id: true } })
          : await tx.supplier.create({ data: { ...supplierData, platform: source.platform }, select: { id: true } });
        supplierId = supplier.id;
      }
      const priorSource = await tx.productSource.findUnique({ where: { platform_externalProductId: { platform: source.platform, externalProductId: source.externalProductId } },
        select: { productId: true, product: { select: { curationStatus: true, isActive: true, verifiedById: true, verifiedAt: true,
          translations: { select: { locale: true, title: true, description: true, isVerified: true } } } } } });
      const translations: Array<{ locale: Locale; title: string; description?: string; isMachineTranslated: boolean }> = [
        { locale: Locale.ZH, title: item.titleZh, description: item.descriptionZh, isMachineTranslated: false },
        { locale: Locale.FR, ...item.translations.fr }, { locale: Locale.MG, ...item.translations.mg },
      ];
      const priorTranslations = new Map(priorSource?.product.translations.map((translation) => [translation.locale, translation]) ?? []);
      const translationsChanged = translations.some((translation) => {
        const previous = priorTranslations.get(translation.locale);
        return !previous || previous.title !== translation.title || (previous.description ?? undefined) !== translation.description;
      });
      const sku = `MT-${source.platform}-${digest(source.externalProductId)}`;
      const productData = { supplierId, sourcePlatform: source.platform, basePriceCny: item.priceCny,
        availabilityStatus: item.availability, minOrderQuantity: item.minOrderQuantity,
        estimatedWeightGrams: item.estimatedWeightGrams, estimatedVolumeCm3: item.estimatedVolumeCm3, sourceLastCheckedAt: new Date() };
      const product = priorSource
        ? await tx.product.update({ where: { id: priorSource.productId }, data: { ...productData,
          ...(translationsChanged ? { curationStatus: ProductCurationStatus.PENDING_REVIEW, isActive: false, verifiedById: null, verifiedAt: null } : {}) }, select: { id: true } })
        : await tx.product.create({ data: { ...productData, sku, curationStatus: ProductCurationStatus.IMPORTED_DRAFT, isActive: false }, select: { id: true } });
      for (const translationData of translations) {
        const previous = priorTranslations.get(translationData.locale);
        const isVerified = translationData.locale === Locale.ZH ? false : (translationsChanged ? false : previous?.isVerified ?? false);
        await tx.productTranslation.upsert({ where: { productId_locale: { productId: product.id, locale: translationData.locale } },
          create: { productId: product.id, ...translationData, isVerified },
          update: { title: translationData.title, description: translationData.description, isMachineTranslated: translationData.isMachineTranslated, isVerified } });
      }
      await tx.productSource.upsert({ where: { platform_externalProductId: { platform: source.platform, externalProductId: source.externalProductId } },
        create: { productId: product.id, platform: source.platform, externalProductId: source.externalProductId,
          sourceUrl: source.sourceUrl, rawTitleZh: item.titleZh, rawPriceCny: item.priceCny, rawPayload: safeSnapshot as Prisma.InputJsonValue,
          availabilityStatus: item.availability, lastSyncedAt: new Date() },
        update: { productId: product.id, sourceUrl: source.sourceUrl, rawTitleZh: item.titleZh, rawPriceCny: item.priceCny,
          rawPayload: safeSnapshot as Prisma.InputJsonValue, availabilityStatus: item.availability, lastSyncedAt: new Date(), lastSyncError: null } });
      await tx.productVariant.updateMany({ where: { productId: product.id }, data: { isAvailable: false } });
      for (const variant of item.variants) {
        const variantSku = `MTV-${digest(`${source.platform}:${source.externalProductId}:${variant.sourceSkuId}`)}`;
        await tx.productVariant.upsert({ where: { sku: variantSku }, create: { productId: product.id, sku: variantSku,
          sourceSkuId: variant.sourceSkuId, titleZh: variant.titleZh, titleFr: variant.titleFr, titleMg: variant.titleMg,
          priceCny: variant.priceCny, stockQuantity: variant.stockQuantity, weightGrams: variant.weightGrams,
          attributesSummary: variant.attributes as Prisma.InputJsonValue | undefined, isAvailable: true },
          update: { productId: product.id, sourceSkuId: variant.sourceSkuId, titleZh: variant.titleZh, titleFr: variant.titleFr,
            titleMg: variant.titleMg, priceCny: variant.priceCny, stockQuantity: variant.stockQuantity,
            weightGrams: variant.weightGrams, attributesSummary: variant.attributes as Prisma.InputJsonValue | undefined, isAvailable: true } });
      }
      await tx.productImage.updateMany({ where: { productId: product.id }, data: { isPrimary: false } });
      for (const [index, image] of item.images.entries()) {
        const imageSourceUrl = image.sourceUrl ?? image.storageUrl;
        const existing = await tx.productImage.findFirst({ where: { productId: product.id, sourceUrl: imageSourceUrl }, select: { id: true } });
        const imageData = { sourceUrl: imageSourceUrl, storageUrl: image.storageUrl, altText: image.altText, sortOrder: index, isPrimary: index === 0 };
        if (existing) await tx.productImage.update({ where: { id: existing.id }, data: imageData });
        else await tx.productImage.create({ data: { productId: product.id, ...imageData } });
      }
      const updatedJob = await tx.productImport.update({ where: { id: jobId }, data: { productId: product.id, externalProductId: source.externalProductId,
        status: ImportStatus.MERGED, rawSnapshot: safeSnapshot as Prisma.InputJsonValue, errorMessage: null, importedAt: new Date() },
        select: { id: true, productId: true, status: true, platform: true, sourceUrl: true, externalProductId: true, importedAt: true, createdAt: true } });
      await tx.auditLog.create({ data: { actorId: userId, action: priorSource ? 'PRODUCT_SOURCE_REFRESHED' : 'PRODUCT_IMPORTED', entityType: 'Product', entityId: product.id,
        afterState: { importId: jobId, platform: source.platform } } });
      return updatedJob;
    });
  }

  async list(userId: string, roles: RoleType[], query: ProductImportQueryDto) {
    const staff = roles.some((role) => staffRoles.includes(role));
    const where = staff ? {} : { requestedById: userId };
    const [items, total] = await Promise.all([
      this.prisma.productImport.findMany({ where, skip: (query.page - 1) * query.pageSize, take: query.pageSize,
        orderBy: { createdAt: 'desc' }, select: { id: true, productId: true, platform: true, sourceUrl: true,
          externalProductId: true, status: true, errorMessage: true, importedAt: true, createdAt: true } }),
      this.prisma.productImport.count({ where }),
    ]);
    return { items, pagination: { page: query.page, pageSize: query.pageSize, total, pageCount: Math.ceil(total / query.pageSize) } };
  }

  async find(userId: string, roles: RoleType[], id: string) {
    const staff = roles.some((role) => staffRoles.includes(role));
    const job = await this.prisma.productImport.findFirst({ where: { id, ...(staff ? {} : { requestedById: userId }) },
      select: { id: true, productId: true, platform: true, sourceUrl: true, externalProductId: true, status: true,
        errorMessage: true, importedAt: true, createdAt: true } });
    if (!job) throw new NotFoundException({ code: 'PRODUCT_IMPORT_NOT_FOUND' });
    return job;
  }
}
