import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CatalogStatus, CatalogSourceType } from '@db';
import type { CatalogProductResponseDto } from './catalog-product-response.dto';

export class CatalogResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: CatalogSourceType })
  sourceType: CatalogSourceType;

  @ApiPropertyOptional()
  fileName: string | null;

  @ApiPropertyOptional()
  fileUrl: string | null;

  @ApiPropertyOptional()
  mimeType: string | null;

  @ApiPropertyOptional()
  rawText: string | null;

  @ApiProperty({ enum: CatalogStatus })
  status: CatalogStatus;

  @ApiPropertyOptional()
  errorMessage: string | null;

  @ApiPropertyOptional()
  ocrResultText: string | null;

  @ApiPropertyOptional()
  externalSupplierId: string | null;

  @ApiPropertyOptional()
  externalSupplierName: string | null;

  @ApiPropertyOptional()
  externalSupplierEmail: string | null;

  @ApiPropertyOptional()
  externalSupplierPhone: string | null;

  @ApiPropertyOptional()
  externalSupplierCity: string | null;

  @ApiPropertyOptional()
  externalSupplierCountry: string | null;

  @ApiPropertyOptional()
  confirmedAt: Date | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiPropertyOptional({ type: [Object] })
  products?: CatalogProductResponseDto[];

  @ApiPropertyOptional()
  _count?: { products: number };
}
