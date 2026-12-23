import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { success } from '../common/api-response.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthService } from './google-auth.service.js';
import { GoogleExchangeDto, GoogleStartQuery, LoginDto, PasswordResetDto, PhoneDto, RefreshDto, RegisterDto, ResetRequestDto, TokenDto } from './auth.dto.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from './current-user.decorator.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly google: GoogleAuthService) {}

  @Get('google/start') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Start Google sign-in', description: 'Redirects to Google (authorization code + PKCE). 503 AUTH_GOOGLE_NOT_CONFIGURED when the Google client is not set up.' })
  @ApiFoundResponse({ description: 'Redirect to accounts.google.com' })
  async googleStart(@Query() query: GoogleStartQuery, @Res() response: Response) {
    response.redirect(302, await this.google.start(query.client));
  }

  @Get('google/callback') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Google redirect target', description: 'Validates state, PKCE and the ID token, then redirects to the configured app with #code=<one-time code> or #error=<reason>.' })
  @ApiFoundResponse({ description: 'Redirect to the mobile or desktop app' })
  async googleCallback(@Query() query: Record<string, unknown>, @Res() response: Response) {
    const target = await this.google.callback(query);
    if (!target) throw new BadRequestException({ code: 'AUTH_GOOGLE_STATE_INVALID' });
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.redirect(302, target);
  }

  @Post('google/exchange') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Exchange the one-time Google code for a session', description: 'Single use, expires 60 seconds after the callback. Returns the same payload as /auth/login.' })
  async googleExchange(@Body() dto: GoogleExchangeDto, @Req() request: Request) {
    return success(await this.google.exchange(dto.code, dto.client, request), 'loginSucceeded');
  }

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
