import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { success } from '../common/api-response.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthService } from './google-auth.service.js';
import { FacebookAuthService } from './facebook-auth.service.js';
import { FacebookDataDeletionDto, GoogleExchangeDto, GoogleStartQuery, LoginDto, PasswordResetDto, PhoneDto, RefreshDto, RegisterDto, ResetRequestDto, TokenDto } from './auth.dto.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from './current-user.decorator.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly google: GoogleAuthService, private readonly facebook: FacebookAuthService) {}

  @Get('facebook/start') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Start Facebook sign-in', description: 'Redirects to the Facebook login dialog. 503 AUTH_FACEBOOK_NOT_CONFIGURED when the Meta app is not set up.' })
  @ApiFoundResponse({ description: 'Redirect to www.facebook.com' })
  async facebookStart(@Query() query: GoogleStartQuery, @Res() response: Response) {
    response.redirect(302, await this.facebook.start(query.client));
  }

  @Get('facebook/callback') @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Facebook redirect target', description: 'Validates state, exchanges the code, checks the token with debug_token, then redirects to the configured app with #code=<one-time code> or #error=<reason>.' })
  @ApiFoundResponse({ description: 'Redirect to the mobile or desktop app' })
  async facebookCallback(@Query() query: Record<string, unknown>, @Res() response: Response) {
    const target = await this.facebook.callback(query);
    if (!target) throw new BadRequestException({ code: 'AUTH_GOOGLE_STATE_INVALID' });
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.redirect(302, target);
  }

  @Post('facebook/data-deletion') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Meta data deletion callback', description: 'Verifies signed_request with the app secret, removes the Facebook link and returns { url, confirmation_code } as Meta requires.' })
  async facebookDataDeletion(@Body() dto: FacebookDataDeletionDto) {
    return this.facebook.dataDeletion(dto.signed_request);
  }

  @Post('oauth/exchange') @HttpCode(HttpStatus.OK) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Exchange a one-time Google or Facebook code for a session', description: 'Single use, expires 60 seconds after the callback. Returns the same payload as /auth/login.' })
  async oauthExchange(@Body() dto: GoogleExchangeDto, @Req() request: Request) {
    return success(await this.google.exchange(dto.code, dto.client, request), 'loginSucceeded');
  }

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

  @Post('logout-refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async logoutWithRefreshToken(@Body() dto: RefreshDto) {
    await this.auth.logoutWithRefreshToken(dto.refreshToken);
    return success(null, 'loggedOut');
  }

  @Post('email-verification/request') @HttpCode(HttpStatus.ACCEPTED) @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send a confirmation link to the signed-in user\'s e-mail', description: '409 AUTH_EMAIL_ALREADY_VERIFIED, 400 AUTH_EMAIL_MISSING, 503 AUTH_DELIVERY_UNAVAILABLE.' })
  async requestEmailVerification(@CurrentUser() user: AuthenticatedUser) { return success(await this.auth.requestEmailVerification(user.id), 'verificationSent'); }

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
