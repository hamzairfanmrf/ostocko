import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { RequireFeature } from '@/common/decorators/require-feature.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { SupplierProductsService } from './supplier-products.service';
import { UploadsService } from '@/modules/uploads/uploads.service';
import { CreateSupplierProductDto } from './dto/create-supplier-product.dto';
import { UpdateSupplierProductDto } from './dto/update-supplier-product.dto';
import { ListSupplierProductQueryDto } from './dto/list-supplier-product-query.dto';
import { SearchProductsQueryDto } from './dto/search-products-query.dto';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';

@ApiTags('supplier-products')
@Controller('supplier-products')
export class SupplierProductsController {
  constructor(
    private readonly service: SupplierProductsService,
    private readonly uploadsService: UploadsService,
  ) {}

  @Post()
  @RequirePermission('catalog.create')
  @RequireFeature('supplier_products')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Create supplier product (supplier only) — supports image file via `image` field or imageUrl JSON',
  })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSupplierProductDto,
    @UploadedFile() image?: MulterFile,
  ) {
    if (image?.buffer) {
      const saved = await this.uploadsService.saveSupplierProductImage(image);
      dto.imageUrl = saved.url;
    }
    return this.service.create(user, dto);
  }

  @Get('search')
  @ApiOperation({
    summary:
      'Unified product search across platform + external catalogs (pharmacy-facing, typeahead, free-text fallback)',
  })
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SearchProductsQueryDto,
  ) {
    return this.service.search(user, query);
  }

  @Get()
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'List own supplier products (supplier only)' })
  listOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListSupplierProductQueryDto,
  ) {
    return this.service.listOwn(user, query);
  }

  @Get('supplier/:orgId')
  @ApiOperation({
    summary: 'List active products for a supplier (public, pharmacy-facing)',
  })
  listBySupplier(
    @Param('orgId', ParseCuidPipe) orgId: string,
    @Query() query: ListSupplierProductQueryDto,
  ) {
    return this.service.listBySupplier(orgId, query);
  }

  @Get(':id')
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'Get own supplier product by id' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.getById(user, id);
  }

  @Patch(':id')
  @RequirePermission('catalog.update')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Update own supplier product — supports image file via `image` field',
  })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateSupplierProductDto,
    @UploadedFile() image?: MulterFile,
  ) {
    if (image?.buffer) {
      const saved = await this.uploadsService.saveSupplierProductImage(image);
      dto.imageUrl = saved.url;
    }
    return this.service.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Soft-delete own supplier product' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.remove(user, id);
  }
}
