import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProductImportController } from './product-import.controller.js';
import { ProductImportService } from './product-import.service.js';
@Module({ imports: [AuthModule], controllers: [ProductImportController], providers: [ProductImportService] })
export class ProductImportModule {}
