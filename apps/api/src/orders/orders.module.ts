import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ShippingModule } from '../shipping/shipping.module.js';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({ imports: [AuthModule, ExchangeRatesModule, ShippingModule], controllers: [OrdersController], providers: [OrdersService] })
export class OrdersModule {}
