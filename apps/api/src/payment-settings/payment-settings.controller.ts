import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleType } from '../../generated/prisma/client.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { success } from '../common/api-response.js';
import { PaymentSettingsService } from './payment-settings.service.js';

@ApiTags('Payment settings')
@Controller('payment-settings')
export class PublicPaymentSettingsController {
  constructor(private readonly settings: PaymentSettingsService) {}
  @Get() async list() { return success((await this.settings.list()).filter((s) => s.enabled), 'paymentSettingsRetrieved'); }
}

@ApiTags('Admin · payment settings') @ApiBearerAuth() @UseGuards(AccessTokenGuard, RolesGuard)
@Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN) @Controller('admin/payment-settings')
export class AdminPaymentSettingsController {
  constructor(private readonly settings: PaymentSettingsService) {}
  @Get() async list() { return success(await this.settings.list(), 'paymentSettingsRetrieved'); }
  @Patch() async update(@Body() body: unknown) { return success(await this.settings.update(body), 'paymentSettingsUpdated'); }
}
