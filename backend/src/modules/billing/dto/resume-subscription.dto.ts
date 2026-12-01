import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class ResumeSubscriptionDto {
  @ApiPropertyOptional({
    description: 'When the subscription resumes. Defaults to "immediately".',
    enum: ['immediately', 'next_billing_period'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['immediately', 'next_billing_period'])
  effectiveFrom?: 'immediately' | 'next_billing_period';
}
