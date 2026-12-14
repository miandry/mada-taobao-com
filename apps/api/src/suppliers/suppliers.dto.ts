import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SourcePlatform } from '../../generated/prisma/client.js';

export class SupplierQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 24, maximum: 100 }) @IsOptional() @Transform(({ value }) => Number(value)) @IsInt() @Min(1) @Max(100) pageSize = 24;
  @ApiPropertyOptional({ enum: SourcePlatform }) @IsOptional() @IsEnum(SourcePlatform) platform?: SourcePlatform;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @IsString() @MaxLength(100) search?: string;
  @ApiPropertyOptional({ enum: ['fr', 'mg'] }) @IsOptional() @IsIn(['fr', 'mg']) locale?: 'fr' | 'mg';
}

export class SupplierReviewDto {
  @ApiProperty() @IsBoolean() isVerified!: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isBlacklisted?: boolean;
}
