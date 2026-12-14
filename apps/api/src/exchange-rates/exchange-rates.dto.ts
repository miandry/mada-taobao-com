import { Transform } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SetExchangeRateDto {
  @ApiProperty({ description: 'Malagasy Ariary for one Chinese Yuan (CNY)', example: 635.425, minimum: 0.00000001 })
  @Transform(({ value }) => Number(value))
  @IsNumber({ maxDecimalPlaces: 8 })
  @Min(0.00000001)
  @Max(1000000)
  rate!: number;
}
