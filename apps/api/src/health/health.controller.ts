import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';
import { success } from '../common/api-response.js';
@ApiTags('Health') @Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() live() { return success({ status: 'ok' }, 'healthOk'); }
  @Get('ready') async ready() {
    try { await this.prisma.$queryRaw`SELECT 1`; return success({ status: 'ready', dependencies: { postgres: 'ok' } }, 'healthOk'); }
    catch { throw new HttpException({ code: 'SYSTEM_NOT_READY' }, HttpStatus.SERVICE_UNAVAILABLE); }
  }
}
