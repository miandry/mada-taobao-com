import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { success } from '../common/api-response.js';
import { AuthService } from './auth.service.js';
import { LoginDto, PasswordResetDto, PhoneDto, RefreshDto, RegisterDto, ResetRequestDto, TokenDto } from './auth.dto.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from './current-user.decorator.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register') @HttpCode(HttpStatus.CREATED) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto) { const data = await this.auth.register(dto); return success(data, 'registered'); }

  @Post('login') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Req() request: Request) { return success(await this.auth.login(dto, request), 'loginSucceeded'); }

  @Post('refresh') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async refresh(@Body() dto: RefreshDto) { return success(await this.auth.refresh(dto.refreshToken), 'loginSucceeded'); }

  @Post('logout') @HttpCode(HttpStatus.OK) @ApiBearerAuth() @UseGuards(AccessTokenGuard)
  async logout(@CurrentUser() user: AuthenticatedUser) { await this.auth.logout(user.id, user.sessionId); return success(null, 'loggedOut'); }

  @Post('verify') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async verify(@Body() dto: TokenDto) { await this.auth.verifyAccount(dto.token); return success(null, 'verificationAccepted'); }

  @Post('verification/request') @HttpCode(HttpStatus.ACCEPTED) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async requestVerification(@Body() dto: ResetRequestDto) { await this.auth.requestVerification(dto.identifier); return success(null, 'verificationSent'); }

  @Post('phone-verification/request') @HttpCode(HttpStatus.ACCEPTED) @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async requestPhoneVerification(@CurrentUser() user: AuthenticatedUser, @Body() dto: PhoneDto) {
    await this.auth.requestPhoneVerification(user.id, dto.phone); return success(null, 'verificationSent');
  }

  @Post('phone-verification/confirm') @HttpCode(HttpStatus.OK) @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async confirmPhoneVerification(@CurrentUser() user: AuthenticatedUser, @Body() dto: TokenDto) {
    await this.auth.confirmPhoneVerification(user.id, dto.token); return success(null, 'verificationAccepted');
  }

  @Post('password-reset/request') @HttpCode(HttpStatus.ACCEPTED) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async requestPasswordReset(@Body() dto: ResetRequestDto, @Req() request: Request) {
    await this.auth.requestPasswordReset(dto.identifier, request.ip); return success(null, 'passwordResetSent');
  }

  @Post('password-reset/complete') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async resetPassword(@Body() dto: PasswordResetDto) { await this.auth.resetPassword(dto.token, dto.newPassword); return success(null, 'passwordReset'); }
}
