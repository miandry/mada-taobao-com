import { Body, Controller, Get, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { RoleType } from '../../generated/prisma/client.js';
import { success } from '../common/api-response.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Admin · orders')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly service: OrdersService) {}

  @Get()
  async list(@Query('status') status?: string) {
    return success(await this.service.adminList(status), 'productImportsRetrieved');
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    return success(await this.service.adminGet(id), 'productImportsRetrieved');
  }

  @Get(':id/payment-proof')
  async proofImg(@Param('id') id: string, @Res() res: Response) {
    const { buf, type } = await this.service.proofImage(null, id);
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.send(buf);
  }

  @Post(':id/validate')
  async validate(@CurrentUser() u: AuthenticatedUser, @Param('id') id: string) {
    return success(await this.service.adminValidate(u.id, id), 'productImportsRetrieved');
  }

  @Post(':id/reject')
  async reject(@CurrentUser() u: AuthenticatedUser, @Param('id') id: string, @Body() body: { reason?: string }) {
    return success(await this.service.adminReject(u.id, id, body?.reason), 'productImportsRetrieved');
  }

  @Patch(':id/shipping')
  async shipping(@CurrentUser() u: AuthenticatedUser, @Param('id') id: string, @Body() body: { complementMga?: unknown; note?: unknown; reviewed?: unknown; realMga?: unknown }) {
    return success(await this.service.adminSetShipping(u.id, id, body ?? {}), 'productImportsRetrieved');
  }

  @Patch(':id/status')
  async status(@CurrentUser() u: AuthenticatedUser, @Param('id') id: string, @Body() body: { status?: string }) {
    return success(await this.service.adminSetStatus(u.id, id, body?.status), 'productImportsRetrieved');
  }
}
