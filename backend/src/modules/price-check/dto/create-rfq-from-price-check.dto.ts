import { IsBoolean, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRfqFromPriceCheckDto {
  @ApiPropertyOptional({
    description:
      'Also request the lines no supplier lists yet, so suppliers can quote them (default false)',
  })
  @IsOptional()
  @IsBoolean()
  includeUnmatched?: boolean;
}
