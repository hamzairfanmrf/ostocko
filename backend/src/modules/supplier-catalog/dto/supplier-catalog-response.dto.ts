import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CatalogStatus, CatalogSourceType } from '@db';

export class SupplierCatalogResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: CatalogSourceType }) sourceType: CatalogSourceType;
  @ApiPropertyOptional() fileName: string | null;
  @ApiPropertyOptional() fileUrl: string | null;
  @ApiPropertyOptional() mimeType: string | null;
  @ApiPropertyOptional() rawText: string | null;
  @ApiPropertyOptional() ocrResultText: string | null;
  @ApiProperty({ enum: CatalogStatus }) status: CatalogStatus;
  @ApiPropertyOptional() errorMessage: string | null;
  @ApiPropertyOptional() confirmedAt: Date | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
  @ApiPropertyOptional() _count?: { products: number };
  @ApiPropertyOptional()
  products?: import('@/modules/supplier-products/dto/supplier-product-response.dto').SupplierProductResponseDto[];
}
