import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductAvailability, SourcePlatform } from '../../generated/prisma/client.js';

export class ProductQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 24, maximum: 100 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) @Max(100) pageSize = 24;
  @ApiPropertyOptional({ maxLength: 120 }) @IsOptional() @IsString() @MaxLength(120) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional({ enum: SourcePlatform }) @IsOptional() @IsEnum(SourcePlatform) sourcePlatform?: SourcePlatform;
  @ApiPropertyOptional({ enum: ProductAvailability }) @IsOptional() @IsEnum(ProductAvailability) availability?: ProductAvailability;
  @ApiPropertyOptional({ enum: ['newest', 'price'], default: 'newest' }) @IsOptional() @IsIn(['newest', 'price']) sortBy: 'newest' | 'price' = 'newest';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' }) @IsOptional() @IsIn(['asc', 'desc']) sortOrder: 'asc' | 'desc' = 'desc';
  @ApiPropertyOptional({ enum: ['fr', 'mg'] }) @IsOptional() @IsIn(['fr', 'mg']) locale?: 'fr' | 'mg';
}

export class ProductImportDto {
  @ApiPropertyOptional({ example: 'https://item.taobao.com/item.htm?id=123456789' })
  @IsString() @MaxLength(2048) sourceUrl!: string;
}

export class ProductCurationDto {
  @ApiPropertyOptional({ enum: ['PENDING_REVIEW', 'VERIFIED', 'ARCHIVED'] })
  @IsIn(['PENDING_REVIEW', 'VERIFIED', 'ARCHIVED']) status!: 'PENDING_REVIEW' | 'VERIFIED' | 'ARCHIVED';
}

export class ProductTranslationDto {
  @ApiProperty({ maxLength: 500 }) @IsString() @MaxLength(500) title!: string;
  @ApiPropertyOptional({ maxLength: 20000 }) @IsOptional() @IsString() @MaxLength(20000) description?: string;
}
