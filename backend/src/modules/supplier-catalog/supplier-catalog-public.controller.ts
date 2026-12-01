import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { SupplierCatalogService } from './supplier-catalog.service';
import { ListSupplierCatalogQueryDto } from './dto/list-supplier-catalog-query.dto';
import { ListSupplierCatalogProductsQueryDto } from './dto/list-supplier-catalog-products-query.dto';

@ApiTags('suppliers-catalogs-public')
@Controller('suppliers')
export class SupplierCatalogPublicController {
  constructor(private readonly service: SupplierCatalogService) {}

  @Get(':orgId/catalogs')
  @ApiOperation({
    summary:
      'List completed supplier catalogs for a supplier (pharmacy-facing)',
  })
  listPublic(
    @Param('orgId', ParseCuidPipe) orgId: string,
    @Query() query: ListSupplierCatalogQueryDto,
  ) {
    return this.service.listPublic(orgId, query);
  }

  @Get(':orgId/catalogs/:id')
  @ApiOperation({
    summary: 'Get completed supplier catalog with products (pharmacy-facing)',
  })
  getPublic(
    @Param('orgId', ParseCuidPipe) orgId: string,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.getByIdPublic(orgId, id);
  }

  @Get(':orgId/catalogs/:id/products')
  @ApiOperation({
    summary: 'List active products for a supplier catalog (pharmacy-facing)',
  })
  getProductsPublic(
    @Param('orgId', ParseCuidPipe) orgId: string,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Query() query: ListSupplierCatalogProductsQueryDto,
  ) {
    return this.service.getProductsPublic(orgId, catalogId, query);
  }
}
