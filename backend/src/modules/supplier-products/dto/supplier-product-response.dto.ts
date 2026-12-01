import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SupplierProductResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  productName: string;

  @ApiPropertyOptional()
  description: string | null;

  @ApiPropertyOptional()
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

  @ApiPropertyOptional()
  manufacturer: string | null;

  @ApiPropertyOptional()
  expiryDate: Date | null;

  @ApiPropertyOptional()
  catalogId: string | null;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  isClearance: boolean;

  @ApiPropertyOptional()
  clearancePrice: number | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiPropertyOptional()
  imageUrl: string | null;
}
