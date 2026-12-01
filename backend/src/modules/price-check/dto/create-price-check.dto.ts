import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePriceCheckDto {
  @ApiPropertyOptional({ description: 'Label for this price check' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({
    description:
      'Pasted list, used when no file is uploaded. Either a table with a header row, or one product per line as "name; quantity; price".',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200_000)
  text?: string;
}
