import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Validate,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CatalogSourceType } from '@db';
import type {
  ValidationArguments,
  ValidatorConstraintInterface,
} from 'class-validator';
import { ValidatorConstraint } from 'class-validator';

@ValidatorConstraint({ name: 'supplierCatalogTextContent', async: false })
class SupplierCatalogTextContentValidator implements ValidatorConstraintInterface {
  validate(text: string) {
    if (!text) return false;
    const words = text.match(/\b[a-zA-Z]{3,}\b/g);
    return !!words && words.length >= 3;
  }
  defaultMessage(_args: ValidationArguments) {
    return 'Catalog text must contain at least 3 words of 3 or more letters';
  }
}

export class CreateSupplierCatalogDto {
  @ApiProperty({
    description: 'Display name for this catalog (e.g. My Catalog-Jan-2026)',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  name: string;

  @ApiProperty({ enum: CatalogSourceType })
  @IsEnum(CatalogSourceType)
  sourceType: CatalogSourceType;

  @ApiPropertyOptional({ description: 'Raw text content (for TEXT type)' })
  @IsOptional()
  @IsString()
  @MinLength(50)
  @MaxLength(50000)
  @Validate(SupplierCatalogTextContentValidator)
  rawText?: string;
}
