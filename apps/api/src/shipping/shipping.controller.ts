import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleType } from '../../generated/prisma/client.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { success } from '../common/api-response.js';
import { PaymentsService } from './payments.service.js';
import { ShippingService } from './shipping.service.js';

@ApiTags('Shipping') @Controller('shipping')
export class ShippingController {
  constructor(private readonly s: ShippingService) {}
  @Post('estimate') async estimate(@Body() b: { items?: unknown }) { return success(await this.s.estimate(b?.items), 'productImportsRetrieved'); }
}

@ApiTags('Admin · shipping tariffs') @ApiBearerAuth() @UseGuards(AccessTokenGuard, RolesGuard)
@Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN) @Controller('admin/shipping-tariffs')
export class AdminShippingController {
  constructor(private readonly s: ShippingService) {}
  @Get('settings') async getSettings() { return success(this.s.serSettings(await this.s.getSettings()), 'productImportsRetrieved'); }
  @Patch('settings') async setSettings(@Body() b: Record<string, unknown>) { return success(await this.s.updateSettings(b ?? {}), 'productImportsRetrieved'); }
  @Get() async list() { return success(await this.s.list(), 'productImportsRetrieved'); }
  @Post() async create(@Body() b: Record<string, unknown>) { return success(await this.s.create(b ?? {}), 'productImportsRetrieved'); }
  @Patch(':id') async update(@Param('id') id: string, @Body() b: Record<string, unknown>) { return success(await this.s.update(id, b ?? {}), 'productImportsRetrieved'); }
  @Delete(':id') async remove(@Param('id') id: string) { return success(await this.s.remove(id), 'productImportsRetrieved'); }
}

@ApiTags('Payments') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('payments')
export class PaymentsController {
  constructor(private readonly p: PaymentsService) {}
  @Post() async start(@CurrentUser() user: AuthenticatedUser, @Body() b: Record<string, unknown>) { return success(await this.p.start(user.id, b ?? {}), 'productImportsRetrieved'); }
}
