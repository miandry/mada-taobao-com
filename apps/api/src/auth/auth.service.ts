import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Injectable, ConflictException, UnauthorizedException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SignJWT } from 'jose';
import { hash, verify } from 'argon2';
import { Locale, RoleType, UserStatus, VerificationChannel, VerificationPurpose } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';
import type { Request } from 'express';
import { AuthMessageDeliveryService } from './auth-message-delivery.service.js';

const ACCESS_TTL_SECONDS = 60 * 60;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export type SessionMeta = Pick<Request, 'ip' | 'headers'>;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly messages: AuthMessageDeliveryService) {}

  private async issueAccessToken(userId: string, sessionId: string): Promise<string> {
    const secret = this.config.get<string>('JWT_ACCESS_SECRET');
    if (!secret || Buffer.byteLength(secret) < 32) throw new ServiceUnavailableException({ code: 'AUTH_CONFIGURATION_REQUIRED' });
    return new SignJWT({ sid: sessionId }).setProtectedHeader({ alg: 'HS256' }).setSubject(userId)
      .setIssuer('madataobao-api').setAudience('madataobao-client').setIssuedAt()
      .setExpirationTime(`${ACCESS_TTL_SECONDS}s`).sign(new TextEncoder().encode(secret));
  }

  private getRefreshTokenSecretReady(): void {
    const secret = this.config.get<string>('JWT_REFRESH_SECRET');
    if (!secret || Buffer.byteLength(secret) < 32) throw new ServiceUnavailableException({ code: 'AUTH_CONFIGURATION_REQUIRED' });
  }

  private hashRefreshToken(token: string): string {
    const secret = this.config.get<string>('JWT_REFRESH_SECRET');
    if (!secret || Buffer.byteLength(secret) < 32) throw new ServiceUnavailableException({ code: 'AUTH_CONFIGURATION_REQUIRED' });
    return createHmac('sha256', secret).update(token).digest('hex');
  }

  // Accounts are usable straight away; the e-mail address is confirmed later from the profile (requestEmailVerification).
  async register(dto: RegisterDto) {
    if (!dto.email && !dto.phone) throw new BadRequestException({ code: 'AUTH_CONTACT_REQUIRED' });
    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone?.trim();
    const passwordHash = await hash(dto.password, { type: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    try {
      const userId = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email, phone, passwordHash, status: UserStatus.ACTIVE,
          profile: { create: { firstName: dto.firstName, lastName: dto.lastName, preferredLocale: dto.locale === 'mg' ? Locale.MG : Locale.FR } },
          roles: { create: { role: RoleType.CUSTOMER } } } });
        await tx.auditLog.create({ data: { actorId: user.id, action: 'AUTH_REGISTERED', entityType: 'User', entityId: user.id } });
        return user.id;
      });
      return { userId };
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') throw new ConflictException({ code: 'AUTH_ACCOUNT_EXISTS' });
      throw error;
    }
  }

  // Signed-in user asks for a confirmation link for their own e-mail address.
  async requestEmailVerification(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!user || user.deletedAt || user.status !== UserStatus.ACTIVE) throw new UnauthorizedException({ code: 'AUTH_UNAUTHORIZED' });
    if (!user.email) throw new BadRequestException({ code: 'AUTH_EMAIL_MISSING' });
    if (user.emailVerifiedAt) throw new ConflictException({ code: 'AUTH_EMAIL_ALREADY_VERIFIED' });
    this.messages.assertReady();
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction(async (tx) => {
      await tx.userVerification.updateMany({ where: { userId: user.id, purpose: VerificationPurpose.ACCOUNT_ACTIVATION, verifiedAt: null }, data: { verifiedAt: new Date() } });
      await tx.userVerification.create({ data: { userId: user.id, channel: VerificationChannel.EMAIL, purpose: VerificationPurpose.ACCOUNT_ACTIVATION, target: user.email!,
        codeHash: hashToken(token), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
    });
    await this.messages.send(VerificationChannel.EMAIL, user.email, user.profile?.preferredLocale === Locale.MG ? 'mg' : 'fr', 'account-verification',
      `${this.config.get<string>('PUBLIC_APP_URL') ?? ''}/verify-account#token=${encodeURIComponent(token)}`);
    return { email: user.email };
  }

  async requestVerification(identifier: string) {
    const normalized = identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: normalized }, { phone: identifier.trim() }], status: UserStatus.PENDING_VERIFICATION, deletedAt: null }, include: { profile: true } });
    if (!user) return;
    const channel = user.email ? VerificationChannel.EMAIL : VerificationChannel.PHONE_SMS;
    const target = user.email ?? user.phone!;
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction(async (tx) => {
      await tx.userVerification.updateMany({ where: { userId: user.id, purpose: VerificationPurpose.ACCOUNT_ACTIVATION, verifiedAt: null }, data: { verifiedAt: new Date() } });
      await tx.userVerification.create({ data: { userId: user.id, channel, purpose: VerificationPurpose.ACCOUNT_ACTIVATION, target, codeHash: hashToken(token), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
    });
    await this.messages.send(channel, target, user.profile?.preferredLocale === Locale.MG ? 'mg' : 'fr', 'account-verification', `${this.config.get<string>('PUBLIC_APP_URL') ?? ''}/verify-account#token=${encodeURIComponent(token)}`);
  }

  async verifyAccount(token: string) {
    const verification = await this.prisma.userVerification.findFirst({ where: { codeHash: hashToken(token), purpose: VerificationPurpose.ACCOUNT_ACTIVATION, verifiedAt: null, expiresAt: { gt: new Date() } } });
    if (!verification) throw new BadRequestException({ code: 'AUTH_VERIFICATION_INVALID' });
    await this.prisma.$transaction(async (tx) => {
      await tx.userVerification.update({ where: { id: verification.id }, data: { verifiedAt: new Date() } });
      const user = await tx.user.findUnique({ where: { id: verification.userId }, select: { status: true, email: true } });
      // A link only confirms the address it was sent to, and only wakes accounts that were waiting for it (never a suspended one).
      if (!user || (verification.channel === VerificationChannel.EMAIL && user.email !== verification.target)) throw new BadRequestException({ code: 'AUTH_VERIFICATION_INVALID' });
      await tx.user.update({ where: { id: verification.userId }, data: { ...(user.status === UserStatus.PENDING_VERIFICATION ? { status: UserStatus.ACTIVE } : {}),
        ...(verification.channel === VerificationChannel.EMAIL ? { emailVerifiedAt: new Date() } : { phoneVerifiedAt: new Date() }) } });
      await tx.auditLog.create({ data: { actorId: verification.userId, action: 'AUTH_VERIFIED', entityType: 'User', entityId: verification.userId } });
    });
  }

  async requestPhoneVerification(userId: string, phone: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { profile: true } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new BadRequestException({ code: 'AUTH_VERIFICATION_INVALID' });
    const existing = await this.prisma.user.findFirst({ where: { phone, id: { not: userId }, deletedAt: null }, select: { id: true } });
    if (existing) throw new ConflictException({ code: 'AUTH_ACCOUNT_EXISTS' });
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction(async (tx) => {
      await tx.userVerification.updateMany({ where: { userId, purpose: VerificationPurpose.PHONE_CHANGE, verifiedAt: null }, data: { verifiedAt: new Date() } });
      await tx.userVerification.create({ data: { userId, channel: VerificationChannel.PHONE_SMS, purpose: VerificationPurpose.PHONE_CHANGE,
        target: phone, codeHash: hashToken(token), expiresAt: new Date(Date.now() + 15 * 60 * 1000) } });
      await tx.auditLog.create({ data: { actorId: userId, action: 'AUTH_PHONE_VERIFICATION_REQUESTED', entityType: 'User', entityId: userId } });
    });
    const baseUrl = this.config.get<string>('PUBLIC_APP_URL') ?? '';
    await this.messages.send(VerificationChannel.PHONE_SMS, phone, user.profile?.preferredLocale === Locale.MG ? 'mg' : 'fr', 'phone-verification', `${baseUrl}/verify-phone#token=${encodeURIComponent(token)}`);
  }

  async confirmPhoneVerification(userId: string, token: string) {
    const verification = await this.prisma.userVerification.findFirst({ where: { userId, codeHash: hashToken(token), purpose: VerificationPurpose.PHONE_CHANGE,
      channel: VerificationChannel.PHONE_SMS, verifiedAt: null, expiresAt: { gt: new Date() } } });
    if (!verification) throw new BadRequestException({ code: 'AUTH_VERIFICATION_INVALID' });
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.userVerification.updateMany({ where: { id: verification.id, verifiedAt: null }, data: { verifiedAt: new Date() } });
      if (claimed.count !== 1) throw new BadRequestException({ code: 'AUTH_VERIFICATION_INVALID' });
      await tx.user.update({ where: { id: userId }, data: { phone: verification.target, phoneVerifiedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: userId, action: 'AUTH_PHONE_VERIFIED', entityType: 'User', entityId: userId } });
    });
  }

  async login(dto: LoginDto, meta: SessionMeta) {
    const identifier = dto.identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: identifier }, { phone: dto.identifier.trim() }], deletedAt: null } });
    if (!user || !user.passwordHash || !(await verify(user.passwordHash, dto.password))) {
      await this.prisma.$transaction(async (tx) => {
        if (user) await tx.user.update({ where: { id: user.id }, data: { failedLoginAttempts: { increment: 1 }, ...(user.failedLoginAttempts + 1 >= 10 ? { status: UserStatus.LOCKED, lockedUntil: new Date(Date.now() + 15 * 60 * 1000) } : {}) } });
        await tx.auditLog.create({ data: { actorId: user?.id, action: 'AUTH_LOGIN_FAILED', entityType: 'User', entityId: user?.id ?? 'unknown', ipAddress: meta.ip?.slice(0, 64), userAgent: String(meta.headers['user-agent'] ?? '').slice(0, 500) } });
      });
      throw new UnauthorizedException({ code: 'AUTH_INVALID_CREDENTIALS' });
    }
    if (user.status === UserStatus.LOCKED && user.lockedUntil && user.lockedUntil <= new Date()) {
      await this.prisma.user.update({ where: { id: user.id }, data: { status: UserStatus.ACTIVE, lockedUntil: null } });
      user.status = UserStatus.ACTIVE;
      user.lockedUntil = null;
    }
    if (user.status !== UserStatus.ACTIVE || (user.lockedUntil && user.lockedUntil > new Date())) throw new UnauthorizedException({ code: 'AUTH_INVALID_CREDENTIALS' });
    return this.createSession(user.id, meta, 'AUTH_LOGIN');
  }

  /** Opens a session for an already authenticated user (password or Google) and returns the same payload as /auth/login. */
  async createSession(userId: string, meta: SessionMeta, action: 'AUTH_LOGIN' | 'AUTH_LOGIN_GOOGLE') {
    this.getRefreshTokenSecretReady();
    const sessionId = randomUUID(); const familyId = randomUUID(); const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.create({ data: { id: sessionId, userId, ipAddress: meta.ip?.slice(0, 64), userAgent: String(meta.headers['user-agent'] ?? '').slice(0, 500), expiresAt } });
      await tx.refreshToken.create({ data: { userId, sessionId, tokenHash: this.hashRefreshToken(refreshToken), familyId, expiresAt } });
      await tx.user.update({ where: { id: userId }, data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: userId, action, entityType: 'UserSession', entityId: sessionId, ipAddress: meta.ip?.slice(0, 64), userAgent: String(meta.headers['user-agent'] ?? '').slice(0, 500) } });
    });
    return { accessToken: await this.issueAccessToken(userId, sessionId), refreshToken, expiresIn: ACCESS_TTL_SECONDS };
  }

  async refresh(refreshToken: string) {
    this.getRefreshTokenSecretReady();
    const tokenHash = this.hashRefreshToken(refreshToken);
    const current = await this.prisma.refreshToken.findUnique({ where: { tokenHash }, include: { session: true, user: true } });
    if (!current) throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN' });
    if (current.revokedAt || current.session.revokedAt || current.expiresAt <= new Date() || current.session.expiresAt <= new Date() || current.user.status !== UserStatus.ACTIVE) {
      const recentlyRotated = current.revokedAt && current.replacedByTokenId && Date.now() - current.revokedAt.getTime() < 2 * 60 * 1000;
      if (current.revokedAt && !recentlyRotated) await this.prisma.$transaction([this.prisma.refreshToken.updateMany({ where: { familyId: current.familyId, revokedAt: null }, data: { revokedAt: new Date() } }), this.prisma.userSession.update({ where: { id: current.sessionId }, data: { revokedAt: new Date(), revokeReason: 'refresh_token_reuse' } })]);
      throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN' });
    }
    const nextToken = randomBytes(48).toString('base64url'); const nextId = randomUUID(); const now = new Date();
    const nextExpires = new Date(now.getTime() + REFRESH_TTL_MS);
    const rotated = await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({ data: { id: nextId, userId: current.userId, sessionId: current.sessionId, familyId: current.familyId, tokenHash: this.hashRefreshToken(nextToken), expiresAt: nextExpires } });
      const update = await tx.refreshToken.updateMany({ where: { id: current.id, revokedAt: null }, data: { revokedAt: now, replacedByTokenId: nextId } });
      if (update.count !== 1) throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN' });
      await tx.userSession.update({ where: { id: current.sessionId }, data: { lastActiveAt: now, expiresAt: nextExpires } });
      return true;
    });
    if (!rotated) throw new UnauthorizedException({ code: 'AUTH_INVALID_TOKEN' });
    return { accessToken: await this.issueAccessToken(current.userId, current.sessionId), refreshToken: nextToken, expiresIn: ACCESS_TTL_SECONDS };
  }

  async logout(userId: string, sessionId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'logout' } });
      await tx.refreshToken.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: userId, action: 'AUTH_LOGOUT', entityType: 'UserSession', entityId: sessionId } });
    });
  }

  async logoutWithRefreshToken(refreshToken: string) {
    this.getRefreshTokenSecretReady();

    const tokenHash = this.hashRefreshToken(refreshToken);
    const current = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { userId: true, sessionId: true },
    });

    // Réponse idempotente : ne révèle pas si le token existe.
    if (!current) return;

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();

      const revoked = await tx.userSession.updateMany({
        where: { id: current.sessionId, userId: current.userId, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'logout' },
      });

      await tx.refreshToken.updateMany({
        where: { sessionId: current.sessionId, revokedAt: null },
        data: { revokedAt: now },
      });

      if (revoked.count === 1) {
        await tx.auditLog.create({
          data: {
            actorId: current.userId,
            action: 'AUTH_LOGOUT',
            entityType: 'UserSession',
            entityId: current.sessionId,
          },
        });
      }
    });
  }

  async requestPasswordReset(identifier: string, ip?: string) {
    const normalized = identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({ where: { OR: [{ email: normalized }, { phone: identifier.trim() }], deletedAt: null } });
    if (user) {
      const token = randomBytes(32).toString('base64url');
      await this.prisma.$transaction(async (tx) => {
        await tx.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
        await tx.passwordReset.create({ data: { userId: user.id, tokenHash: hashToken(token), requestedIp: ip?.slice(0, 64), expiresAt: new Date(Date.now() + RESET_TTL_MS) } });
      });
      const profile = await this.prisma.userProfile.findUnique({ where: { userId: user.id }, select: { preferredLocale: true } });
      const channel = user.email ? VerificationChannel.EMAIL : VerificationChannel.PHONE_SMS;
      await this.messages.send(channel, (user.email ?? user.phone)!, profile?.preferredLocale === Locale.MG ? 'mg' : 'fr', 'password-reset', `${this.config.get<string>('PUBLIC_APP_URL') ?? ''}/reset-password#token=${encodeURIComponent(token)}`);
    }
  }

  async resetPassword(token: string, newPassword: string) {
    const reset = await this.prisma.passwordReset.findFirst({ where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } } });
    if (!reset) throw new BadRequestException({ code: 'AUTH_RESET_TOKEN_INVALID' });
    const passwordHash = await hash(newPassword, { type: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 }); const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const marked = await tx.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: now } });
      if (marked.count !== 1) throw new BadRequestException({ code: 'AUTH_RESET_TOKEN_INVALID' });
      await tx.passwordReset.updateMany({ where: { userId: reset.userId, id: { not: reset.id }, usedAt: null }, data: { usedAt: now } });
      await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
      await tx.userSession.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: now, revokeReason: 'password_reset' } });
      await tx.refreshToken.updateMany({ where: { userId: reset.userId, revokedAt: null }, data: { revokedAt: now } });
      await tx.auditLog.create({ data: { actorId: reset.userId, action: 'AUTH_PASSWORD_RESET', entityType: 'User', entityId: reset.userId } });
    });
  }
}
