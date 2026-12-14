import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { success } from '../common/api-response.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { RoleType } from '../../generated/prisma/client.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { ProductCurationDto, ProductQueryDto, ProductTranslationDto } from './products.dto.js';
import { ProductsService } from './products.service.js';

@ApiTags('Products') @Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}
  @Get() async list(@Query() query: ProductQueryDto) { return success(await this.products.list(query), 'productCatalogRetrieved'); }
  @Get(':id') async find(@Param('id', new ParseUUIDPipe()) id: string) { return success(await this.products.findPublic(id), 'productCatalogRetrieved'); }
}

@ApiTags('Products') @ApiBearerAuth() @UseGuards(AccessTokenGuard, RolesGuard)
@Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN, RoleType.PURCHASING_AGENT) @Controller('products')
export class ProductCurationController {
  constructor(private readonly products: ProductsService) {}
  @Patch(':id/curation') async setCuration(@CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: ProductCurationDto) {
    return success(await this.products.setCurationStatus(user.id, id, dto.status), 'productCurationUpdated');
  }
  @Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN)
  @Patch(':id/translations/:locale') async reviewTranslation(@CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string, @Param('locale') locale: string, @Body() dto: ProductTranslationDto) {
    if (locale !== 'fr' && locale !== 'mg') throw new BadRequestException({ code: 'REQUEST_INVALID' });
    return success(await this.products.reviewTranslation(user.id, id, locale, dto), 'productTranslationUpdated');
  }
}
