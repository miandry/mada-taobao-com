import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrencyCode, RoleType } from '../../generated/prisma/client.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { success } from '../common/api-response.js';
import { SetExchangeRateDto } from './exchange-rates.dto.js';
import { ExchangeRatesService } from './exchange-rates.service.js';

@ApiTags('Exchange rates')
@Controller('exchange-rates')
export class PublicExchangeRatesController {
  constructor(private readonly rates: ExchangeRatesService) {}
  @Get('current') async current() { return success(await this.rates.current(), 'exchangeRateRetrieved'); }
}

@ApiTags('Admin · exchange rates') @ApiBearerAuth() @UseGuards(AccessTokenGuard, RolesGuard)
@Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN) @Controller('admin/exchange-rates')
export class AdminExchangeRatesController {
  constructor(private readonly rates: ExchangeRatesService) {}
  @Get('CNY/MGA') async history() { return success(await this.rates.history(), 'exchangeRateRetrieved'); }
  @Patch('CNY/MGA') async update(@CurrentUser() user: AuthenticatedUser, @Body() dto: SetExchangeRateDto) {
    return success(await this.rates.setCurrent(user.id, dto.rate), 'exchangeRateUpdated');
  }
}
