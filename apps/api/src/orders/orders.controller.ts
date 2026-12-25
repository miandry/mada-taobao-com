import { Body, Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { CurrentUser, type AuthenticatedUser } from '../auth/current-user.decorator.js';
import { success } from '../common/api-response.js';
import { OrdersService } from './orders.service.js';

@ApiTags('orders')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @Post()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return success(await this.service.create(user.id, body), 'productImportsRetrieved');
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    return success(await this.service.list(user.id), 'productImportsRetrieved');
  }

  @Get(':id')
  async one(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return success(await this.service.get(user.id, id), 'productImportsRetrieved');
  }

  @Post(':id/payment-proof')
  async proof(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: unknown) {
    return success(await this.service.submitProof(user.id, id, body), 'productImportsRetrieved');
  }

  @Get(':id/payment-proof')
  async proofImg(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Res() res: Response) {
    const { buf, type } = await this.service.proofImage(user.id, id);
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.send(buf);
  }
}
