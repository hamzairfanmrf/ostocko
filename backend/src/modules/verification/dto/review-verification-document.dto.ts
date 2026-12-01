import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/** Admin review of a single verification document. */
export class ReviewVerificationDocumentDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'] })
  @IsIn(['APPROVE', 'REJECT'])
  action!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({ example: 'Document is illegible — please re-upload' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
