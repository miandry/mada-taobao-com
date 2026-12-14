import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RoleType } from '../../generated/prisma/client.js';
import type { AuthenticatedUser } from './current-user.decorator.js';
export const ROLES_KEY = 'required_roles';
export const Roles = (...roles: RoleType[]) => SetMetadata(ROLES_KEY, roles);
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<RoleType[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const user = context.switchToHttp().getRequest<{ user: AuthenticatedUser }>().user;
    if (roles.some((role) => user.roles.includes(role))) return true;
    throw new ForbiddenException({ code: 'AUTH_FORBIDDEN' });
  }
}
