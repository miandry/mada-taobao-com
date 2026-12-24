import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module.js';
import { AdminShippingController, PaymentsController, ShippingController } from './shipping.controller.js';
import { PaymentsService } from './payments.service.js';
import { ShippingService } from './shipping.service.js';

@Module({
  imports: [AuthModule, ExchangeRatesModule],
  controllers: [ShippingController, AdminShippingController, PaymentsController],
  providers: [ShippingService, PaymentsService],
  exports: [ShippingService],
})
export class ShippingModule {}
