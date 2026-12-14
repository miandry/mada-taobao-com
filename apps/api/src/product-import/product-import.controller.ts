import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ImportStatus, RoleType } from '../../generated/prisma/client.js';
import { success } from '../common/api-response.js';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { Roles, RolesGuard } from '../auth/roles.guard.js';
import { CreateProductImportDto, ProductImportQueryDto } from './product-import.dto.js';
import { ProductImportService } from './product-import.service.js';

@ApiTags('Product Imports') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('product-imports')
export class ProductImportController {
  constructor(private readonly imports: ProductImportService) {}

  @Post() @HttpCode(HttpStatus.ACCEPTED) @UseGuards(RolesGuard)
  @Roles(RoleType.ADMIN, RoleType.SUPER_ADMIN, RoleType.PURCHASING_AGENT)
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateProductImportDto) {
    const job = await this.imports.create(user.id, dto);
    const message = job.status === ImportStatus.FAILED ? 'productImportFailed' : 'productImportCreated';
    return success(job, message);
  }

  @Get() async list(@CurrentUser() user: AuthenticatedUser, @Query() query: ProductImportQueryDto) {
    return success(await this.imports.list(user.id, user.roles, query), 'productImportsRetrieved');
  }

  @Get(':id') async find(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return success(await this.imports.find(user.id, user.roles, id), 'productImportsRetrieved');
  }
}
