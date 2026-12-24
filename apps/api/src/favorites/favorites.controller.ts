import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/current-user.decorator.js';
import { success } from '../common/api-response.js';
import { FavoritesService } from './favorites.service.js';

@ApiTags('favorites')
@Controller()
export class FavoritesController {
  constructor(private readonly service: FavoritesService) {}

  @Get('saved-products')
  async savedProducts(@Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('search') search?: string) {
    return success(await this.service.listSaved(Number(page) || 1, Number(pageSize) || 24, search), 'productImportsRetrieved');
  }

  @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Get('favorites')
  async list(@CurrentUser() user: AuthenticatedUser) {
    return success(await this.service.list(user.id), 'productImportsRetrieved');
  }

  @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Post('favorites') @HttpCode(200)
  async add(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    await this.service.add(user.id, body);
    return success(null, 'productImportsRetrieved');
  }

  @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Post('favorites/sync') @HttpCode(200)
  async sync(@CurrentUser() user: AuthenticatedUser, @Body() body: { items?: unknown }) {
    await this.service.sync(user.id, body?.items);
    return success(await this.service.list(user.id), 'productImportsRetrieved');
  }

  @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Delete('favorites/:platform/:externalProductId')
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('platform') platform: string, @Param('externalProductId') id: string) {
    await this.service.remove(user.id, platform, id);
    return success(null, 'productImportsRetrieved');
  }

  /** Internal: called by the mobile server only (shared secret). */
  @Post('search-captures') @HttpCode(200)
  async capture(@Headers('x-capture-secret') secret: string | undefined, @Body() body: unknown) {
    const expected = process.env.SEARCH_CAPTURE_SECRET ?? '';
    const a = Buffer.from(secret ?? '');
    const b = Buffer.from(expected);
    if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) throw new ForbiddenException();
    return success({ queued: await this.service.capture(body) }, 'productImportsRetrieved');
  }
}
