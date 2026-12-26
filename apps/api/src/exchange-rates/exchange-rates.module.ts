import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminExchangeRatesController, PublicExchangeRatesController } from './exchange-rates.controller.js';
import { ExchangeRatesService } from './exchange-rates.service.js';

@Module({ imports: [AuthModule], controllers: [PublicExchangeRatesController, AdminExchangeRatesController], providers: [ExchangeRatesService], exports: [ExchangeRatesService] })
export class ExchangeRatesModule {}
