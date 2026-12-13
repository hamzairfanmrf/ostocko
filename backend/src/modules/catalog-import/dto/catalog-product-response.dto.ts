import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CatalogProductResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  catalogId: string;

  @ApiProperty()
  productName: string;

  @ApiPropertyOptional()
  description: string | null;

  @ApiPropertyOptional()
  imageUrl: string | null;

  @ApiProperty()
  unitPrice: number | null;

  @ApiPropertyOptional()
  currency: string | null;

  @ApiPropertyOptional()
  discountPercent: number | null;

  @ApiPropertyOptional()
  quantity: number | null;

  @ApiPropertyOptional()
  promoQuantity: number | null;

  @ApiPropertyOptional()
  freeQuantity: number | null;

  @ApiPropertyOptional({ description: 'UG — free units per 100 paid' })
  ugPercent: number | null;

  @ApiPropertyOptional()
  manufacturer: string | null;

  @ApiPropertyOptional()
  expiryDate: Date | null;

  @ApiPropertyOptional()
  pageNumber: number | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
