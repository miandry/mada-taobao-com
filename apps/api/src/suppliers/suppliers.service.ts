import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Locale } from '../../generated/prisma/client.js';
import { getRequestContext } from '../common/request-context.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SupplierQueryDto, SupplierReviewDto } from './suppliers.dto.js';

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: SupplierQueryDto) {
    const where = { isVerified: true, isBlacklisted: false,
      ...(query.platform ? { platform: query.platform } : {}),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' as const } } : {}),
      products: { some: { isActive: true, deletedAt: null, curationStatus: 'VERIFIED' as const } },
    };
    const [items, total] = await Promise.all([
      this.prisma.supplier.findMany({ where, skip: (query.page - 1) * query.pageSize, take: query.pageSize,
        orderBy: { name: 'asc' }, select: { id: true, platform: true, name: true, shopUrl: true,
          rating: true, location: true, isVerified: true, _count: { select: { products: true } } } }),
      this.prisma.supplier.count({ where }),
    ]);
    return { items: items.map(({ rating, ...item }) => ({ ...item, rating: rating?.toString() ?? null })),
      pagination: { page: query.page, pageSize: query.pageSize, total, pageCount: Math.ceil(total / query.pageSize) } };
  }

  async findPublic(id: string) {
    const locale = getRequestContext().locale === 'mg' ? Locale.MG : Locale.FR;
    const supplier = await this.prisma.supplier.findFirst({ where: { id, isVerified: true, isBlacklisted: false,
      products: { some: { isActive: true, deletedAt: null, curationStatus: 'VERIFIED' } } },
      select: { id: true, platform: true, name: true, shopUrl: true, rating: true, location: true,
        products: { where: { isActive: true, deletedAt: null, curationStatus: 'VERIFIED' },
          take: 24, orderBy: { createdAt: 'desc' }, select: { id: true, sku: true, basePriceCny: true,
            availabilityStatus: true, translations: { where: { locale: { in: [locale, Locale.FR] } }, select: { locale: true, title: true, description: true } },
            images: { where: { isPrimary: true }, take: 1, select: { storageUrl: true, altText: true } } } } } });
    if (!supplier) throw new NotFoundException({ code: 'SUPPLIER_NOT_FOUND' });
    return { ...supplier, rating: supplier.rating?.toString() ?? null, products: supplier.products.map(({ translations, ...product }) => {
      const translated = translations.find((item) => item.locale === locale) ?? translations.find((item) => item.locale === Locale.FR)!;
      return { ...product, basePriceCny: product.basePriceCny.toString(), title: translated.title, description: translated.description,
        locale: translated.locale === Locale.MG ? 'mg' : 'fr' };
    }) };
  }

  async review(actorId: string, supplierId: string, dto: SupplierReviewDto) {
    const isBlacklisted = dto.isBlacklisted ?? false;
    if (isBlacklisted && dto.isVerified) throw new BadRequestException({ code: 'SUPPLIER_REVIEW_INVALID' });
    const existing = await this.prisma.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
    if (!existing) throw new NotFoundException({ code: 'SUPPLIER_NOT_FOUND' });
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.supplier.update({ where: { id: supplierId }, data: {
        isVerified: isBlacklisted ? false : dto.isVerified, isBlacklisted,
      }, select: { id: true, platform: true, name: true, isVerified: true, isBlacklisted: true } });
      await tx.auditLog.create({ data: { actorId, action: 'SUPPLIER_REVIEW_UPDATED', entityType: 'Supplier', entityId: supplierId,
        afterState: { isVerified: updated.isVerified, isBlacklisted: updated.isBlacklisted } } });
      return updated;
    });
  }
}
