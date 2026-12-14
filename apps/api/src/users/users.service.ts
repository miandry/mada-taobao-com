import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Locale, RoleType, UserStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AddressDto, UpdateProfileDto } from './users.dto.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: {
      id: true, email: true, phone: true, status: true, emailVerifiedAt: true, phoneVerifiedAt: true, createdAt: true,
      profile: { select: { firstName: true, lastName: true, displayName: true, avatarUrl: true, preferredLocale: true, preferredCurrency: true } },
      roles: { where: { revokedAt: null }, select: { role: true } },
    } });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.prisma.userProfile.upsert({ where: { userId }, create: { userId,
      firstName: dto.firstName, lastName: dto.lastName, displayName: dto.displayName,
      ...(dto.preferredLocale ? { preferredLocale: dto.preferredLocale === 'mg' ? Locale.MG : Locale.FR } : {}) },
      update: { firstName: dto.firstName, lastName: dto.lastName, displayName: dto.displayName,
        ...(dto.preferredLocale ? { preferredLocale: dto.preferredLocale === 'mg' ? Locale.MG : Locale.FR } : {}) } });
    return this.getProfile(userId);
  }

  listAddresses(userId: string) {
    return this.prisma.userAddress.findMany({ where: { userId, deletedAt: null }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  }

  async createAddress(userId: string, dto: AddressDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.userAddress.updateMany({ where: { userId, deletedAt: null }, data: { isDefault: false } });
      return tx.userAddress.create({ data: { userId, label: dto.label, recipientName: dto.recipientName, phone: dto.phone,
        countryCode: dto.countryCode ?? 'MG', region: dto.region, city: dto.city, district: dto.district,
        streetLine1: dto.streetLine1, streetLine2: dto.streetLine2, postalCode: dto.postalCode,
        deliveryNotes: dto.deliveryNotes, isDefault: dto.isDefault ?? false } });
    });
  }

  async updateAddress(userId: string, addressId: string, dto: Partial<AddressDto>) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.userAddress.findFirst({ where: { id: addressId, userId, deletedAt: null } });
      if (!current) throw new NotFoundException({ code: 'USER_ADDRESS_NOT_FOUND' });
      if (dto.isDefault) await tx.userAddress.updateMany({ where: { userId, id: { not: addressId }, deletedAt: null }, data: { isDefault: false } });
      return tx.userAddress.update({ where: { id: addressId }, data: {
        label: dto.label, recipientName: dto.recipientName, phone: dto.phone, countryCode: dto.countryCode,
        region: dto.region, city: dto.city, district: dto.district, streetLine1: dto.streetLine1,
        streetLine2: dto.streetLine2, postalCode: dto.postalCode, deliveryNotes: dto.deliveryNotes,
        isDefault: dto.isDefault,
      } });
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    const result = await this.prisma.userAddress.updateMany({ where: { id: addressId, userId, deletedAt: null }, data: { deletedAt: new Date(), isDefault: false } });
    if (!result.count) throw new NotFoundException({ code: 'USER_ADDRESS_NOT_FOUND' });
  }

  async listSessions(userId: string, currentSessionId: string) {
    return this.prisma.userSession.findMany({ where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, deviceName: true, userAgent: true, ipAddress: true, createdAt: true, lastActiveAt: true, expiresAt: true },
      orderBy: { lastActiveAt: 'desc' } }).then((sessions) => sessions.map((session) => ({ ...session, isCurrent: session.id === currentSessionId })));
  }

  async revokeSession(userId: string, sessionId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const session = await tx.userSession.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'user_revoked' } });
      if (!session.count) return false;
      await tx.refreshToken.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: userId, action: 'AUTH_SESSION_REVOKED', entityType: 'UserSession', entityId: sessionId } });
      return true;
    });
    if (!result) throw new NotFoundException({ code: 'AUTH_SESSION_NOT_FOUND' });
  }

  async changeAccountStatus(actorId: string, actorRoles: RoleType[], targetId: string, status: Extract<UserStatus, 'ACTIVE' | 'SUSPENDED'>) {
    if (actorId === targetId) throw new ForbiddenException({ code: 'AUTH_SELF_SUSPENSION_FORBIDDEN' });
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true, status: true, roles: { where: { revokedAt: null }, select: { role: true } } } });
    if (!target) throw new NotFoundException({ code: 'USER_NOT_FOUND' });
    if (target.roles.some(({ role }) => role === RoleType.SUPER_ADMIN)) throw new ForbiddenException({ code: 'AUTH_PROTECTED_ACCOUNT' });
    if (target.roles.some(({ role }) => role === RoleType.ADMIN) && !actorRoles.includes(RoleType.SUPER_ADMIN)) throw new ForbiddenException({ code: 'AUTH_FORBIDDEN' });
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: targetId }, data: { status, ...(status === UserStatus.ACTIVE ? { lockedUntil: null } : {}) } });
      if (status === UserStatus.SUSPENDED) {
        const now = new Date();
        await tx.userSession.updateMany({ where: { userId: targetId, revokedAt: null }, data: { revokedAt: now, revokeReason: 'account_suspended' } });
        await tx.refreshToken.updateMany({ where: { userId: targetId, revokedAt: null }, data: { revokedAt: now } });
      }
      await tx.auditLog.create({ data: { actorId, action: status === UserStatus.SUSPENDED ? 'USER_SUSPENDED' : 'USER_REACTIVATED', entityType: 'User', entityId: targetId, afterState: { status } } });
    });
    return { id: targetId, status };
  }
}
