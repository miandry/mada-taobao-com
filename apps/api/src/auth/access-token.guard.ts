import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { jwtVerify } from 'jose';
import type { Request } from 'express';
import type { RoleType } from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from './current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { requestContext } from '../common/request-context.js';
import { normalizeLocale } from '../i18n/i18n.js';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService, private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const value = request.header('authorization');
    if (!value?.startsWith('Bearer ')) throw new UnauthorizedException({ code: 'AUTH_UNAUTHORIZED' });
    try {
      const secret = this.config.get<string>('JWT_ACCESS_SECRET');
      if (!secret || Buffer.byteLength(secret) < 32) throw new Error('JWT secret is not configured');
      const { payload } = await jwtVerify(value.slice(7), new TextEncoder().encode(secret), { algorithms: ['HS256'], issuer: 'madataobao-api', audience: 'madataobao-client' });
      if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') throw new Error('Invalid token claims');
      const session = await this.prisma.userSession.findFirst({ where: { id: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() }, user: { status: 'ACTIVE', deletedAt: null } }, select: { id: true, userId: true, user: { select: { profile: { select: { preferredLocale: true } }, roles: { where: { revokedAt: null }, select: { role: true } } } } } });
      if (!session) throw new Error('Session is no longer active');
      request.user = { id: session.userId, sessionId: session.id, roles: session.user.roles.map((role) => role.role as RoleType) };
      const contextState = requestContext.getStore();
      if (contextState && !contextState.explicitLocale) contextState.locale = normalizeLocale(session.user.profile?.preferredLocale) ?? contextState.locale;
      return true;
    } catch {
      throw new UnauthorizedException({ code: 'AUTH_UNAUTHORIZED' });
    }
  }
}
