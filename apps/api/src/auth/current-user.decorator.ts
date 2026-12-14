import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { RoleType } from '../../generated/prisma/client.js';
export interface AuthenticatedUser { id: string; sessionId: string; roles: RoleType[] }
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedUser =>
  ctx.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>().user,
);
