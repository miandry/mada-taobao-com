import { IsEmail, IsEnum, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiPropertyOptional({ example: 'client@example.mg' }) @IsOptional() @IsEmail() @MaxLength(320) email?: string;
  @ApiPropertyOptional({ example: '+261341234567' }) @IsOptional() @Matches(/^\+[1-9]\d{7,14}$/) phone?: string;
  @ApiProperty({ minLength: 12, maxLength: 128, writeOnly: true }) @IsString() @MinLength(12) @MaxLength(128) password!: string;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @IsString() @MaxLength(100) firstName?: string;
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @ApiPropertyOptional({ enum: ['fr', 'mg'], default: 'fr' }) @IsOptional() @IsEnum(['fr', 'mg']) locale?: 'fr' | 'mg';
}

export class LoginDto {
  @ApiProperty({ example: 'client@example.mg or +261341234567' }) @IsString() @MaxLength(320) identifier!: string;
  @ApiProperty({ writeOnly: true }) @IsString() @MinLength(1) @MaxLength(128) password!: string;
}

export class RefreshDto { @ApiProperty({ writeOnly: true }) @IsString() @Length(32, 256) refreshToken!: string; }
export class TokenDto { @ApiProperty({ writeOnly: true }) @IsString() @Length(32, 256) token!: string; }
export class PasswordResetDto extends TokenDto { @ApiProperty({ writeOnly: true, minLength: 12 }) @IsString() @MinLength(12) @MaxLength(128) newPassword!: string; }
export class ResetRequestDto { @ApiProperty({ example: 'client@example.mg or +261341234567' }) @IsString() @Length(3, 320) identifier!: string; }
export class PhoneDto { @ApiProperty({ example: '+261341234567' }) @IsString() @Matches(/^\+[1-9]\d{7,14}$/) phone!: string; }
export class GoogleStartQuery { @ApiProperty({ enum: ['mobile', 'desktop'] }) @IsEnum(['mobile', 'desktop']) client!: 'mobile' | 'desktop'; }
export class GoogleExchangeDto {
  @ApiProperty({ writeOnly: true, description: 'One-time code from the #code= fragment, valid 60 seconds.' }) @IsString() @Length(32, 128) code!: string;
  @ApiPropertyOptional({ enum: ['mobile', 'desktop'] }) @IsOptional() @IsEnum(['mobile', 'desktop']) client?: 'mobile' | 'desktop';
}
export class FacebookDataDeletionDto { @ApiProperty({ description: 'signed_request posted by Meta' }) @IsString() @MaxLength(4096) signed_request!: string; }
