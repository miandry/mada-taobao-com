import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminPaymentSettingsController, PublicPaymentSettingsController } from './payment-settings.controller.js';
import { PaymentSettingsService } from './payment-settings.service.js';

@Module({ imports: [AuthModule], controllers: [PublicPaymentSettingsController, AdminPaymentSettingsController], providers: [PaymentSettingsService] })
export class PaymentSettingsModule {}
