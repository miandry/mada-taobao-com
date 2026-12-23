import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthService } from './google-auth.service.js';
import { FacebookAuthService } from './facebook-auth.service.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { RolesGuard } from './roles.guard.js';
import { AuthMessageDeliveryService } from './auth-message-delivery.service.js';
@Module({ controllers: [AuthController], providers: [AuthService, GoogleAuthService, FacebookAuthService, AuthMessageDeliveryService, AccessTokenGuard, RolesGuard], exports: [AccessTokenGuard, RolesGuard] })
export class AuthModule {}
