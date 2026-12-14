import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProductCurationController, ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
@Module({ imports: [AuthModule], controllers: [ProductsController, ProductCurationController], providers: [ProductsService] })
export class ProductsModule {}
