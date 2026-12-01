import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateClassificationDto {
  @ApiProperty({
    example:
      'Classify rows by interpreting each field based on column context...',
    description: 'Classification instructions / training examples for the AI',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  content: string;
}
