import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module.js';
import { AdminAiController, AdminShippingController, PaymentsController, ShippingController } from './shipping.controller.js';
import { PaymentsService } from './payments.service.js';
import { AiSettingsService } from './ai-settings.service.js';
import { ShippingAiService } from './shipping-ai.service.js';
import { ShippingService } from './shipping.service.js';

@Module({
  imports: [AuthModule, ExchangeRatesModule],
  controllers: [ShippingController, AdminShippingController, AdminAiController, PaymentsController],
  providers: [ShippingService, ShippingAiService, AiSettingsService, PaymentsService],
  exports: [ShippingService],
})
export class ShippingModule {}
