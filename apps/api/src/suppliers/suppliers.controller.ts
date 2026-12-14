import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RoleType } from '../../generated/prisma/client.js';
import { success } from '../common/api-response.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { SupplierQueryDto, SupplierReviewDto } from './suppliers.dto.js';
import { SuppliersService } from './suppliers.service.js';

@ApiTags('Suppliers') @Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}
  @Get() async list(@Query() query: SupplierQueryDto) { return success(await this.suppliers.list(query), 'supplierCatalogRetrieved'); }
  @Get(':id') async find(@Param('id', new ParseUUIDPipe()) id: string) { return success(await this.suppliers.findPublic(id), 'supplierCatalogRetrieved'); }
}

@ApiTags('Suppliers') @ApiBearerAuth() @UseGuards(AccessTokenGuard, RolesGuard)
@Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN) @Controller('suppliers')
export class SupplierReviewController {
  constructor(private readonly suppliers: SuppliersService) {}
  @Patch(':id/review') async review(@CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SupplierReviewDto) {
    return success(await this.suppliers.review(actor.id, id, dto), 'supplierReviewUpdated');
  }
}
