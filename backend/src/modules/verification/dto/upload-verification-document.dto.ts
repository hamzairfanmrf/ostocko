import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { VerificationDocumentType } from '@db';

/** Multipart body for saving a verification document (number + optional file). */
export class UploadVerificationDocumentDto {
  @ApiProperty({ enum: VerificationDocumentType })
  @IsEnum(VerificationDocumentType)
  documentType!: VerificationDocumentType;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  documentNumber?: string;
}
