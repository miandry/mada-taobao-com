import { IsBoolean, IsEnum, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { UserStatus } from '../../generated/prisma/client.js';
export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) displayName?: string;
  @ApiPropertyOptional({ enum: ['fr', 'mg'] }) @IsOptional() @IsString() @Matches(/^(fr|mg)$/) preferredLocale?: 'fr' | 'mg';
}
export class AddressDto {
  @ApiProperty() @IsString() @Length(1, 80) label!: string;
  @ApiProperty() @IsString() @Length(1, 150) recipientName!: string;
  @ApiProperty({ example: '+261341234567' }) @IsString() @Matches(/^\+[1-9]\d{7,14}$/) phone!: string;
  @ApiPropertyOptional({ default: 'MG' }) @IsOptional() @IsString() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @ApiProperty() @IsString() @Length(1, 100) region!: string;
  @ApiProperty() @IsString() @Length(1, 100) city!: string;
  @ApiProperty() @IsString() @Length(1, 120) district!: string;
  @ApiProperty() @IsString() @Length(1, 255) streetLine1!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) streetLine2?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) postalCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) deliveryNotes?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
}
export class UpdateAddressDto extends PartialType(AddressDto) {}
export class UpdateAccountStatusDto {
  @ApiProperty({ enum: [UserStatus.ACTIVE, UserStatus.SUSPENDED] })
  @IsEnum([UserStatus.ACTIVE, UserStatus.SUSPENDED]) status!: Extract<UserStatus, 'ACTIVE' | 'SUSPENDED'>;
}
