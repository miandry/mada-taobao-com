import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProductImportDto {
  @ApiProperty({ maxLength: 2048, example: 'https://item.taobao.com/item.htm?id=123456789' })
  @IsString() @MaxLength(2048) sourceUrl!: string;
}

export class ProductImportQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 20, maximum: 100 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) @Max(100) pageSize = 20;
  @ApiPropertyOptional({ enum: ['fr', 'mg'] }) @IsOptional() @IsIn(['fr', 'mg']) locale?: 'fr' | 'mg';
}
