/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UploadedFiles,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { RequireFeature } from '@/common/decorators/require-feature.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { SupplierCatalogService } from './supplier-catalog.service';
import { CreateSupplierCatalogDto } from './dto/create-supplier-catalog.dto';
import { ListSupplierCatalogQueryDto } from './dto/list-supplier-catalog-query.dto';
import { ListSupplierCatalogProductsQueryDto } from './dto/list-supplier-catalog-products-query.dto';
import { ConfirmSupplierCatalogDto } from './dto/confirm-supplier-catalog.dto';
import { UpdateSupplierCatalogDto } from './dto/update-supplier-catalog.dto';
import { UpdateSupplierCatalogProductDto } from './dto/update-supplier-catalog-product.dto';
import { AddSupplierCatalogProductDto } from './dto/add-supplier-catalog-product.dto';
import { UploadsService } from '@/modules/uploads/uploads.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

@ApiTags('supplier-catalogs')
@Controller('supplier-catalogs')
export class SupplierCatalogController {
  constructor(
    private readonly service: SupplierCatalogService,
    private readonly uploadsService: UploadsService,
  ) {}

  @Post()
  @RequirePermission('catalog.create')
  @RequireFeature('catalog_import')
  @UseInterceptors(
    FilesInterceptor('file', 3, { limits: { fileSize: MAX_FILE_SIZE } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Create supplier catalog import (upload file or submit text)',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSupplierCatalogDto,
    @UploadedFiles() files?: MulterFile[],
  ) {
    return this.service.create(user, dto, files);
  }

  @Get()
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'List own supplier catalogs (paginated)' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListSupplierCatalogQueryDto,
  ) {
    return this.service.list(user, query);
  }

  @Get(':id')
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'Get supplier catalog details with products' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.getById(user, id);
  }

  @Get(':id/products')
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'List products for a supplier catalog (paginated)' })
  getProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query() query: ListSupplierCatalogProductsQueryDto,
  ) {
    return this.service.getProducts(user, id, query);
  }

  @Patch(':id/confirm')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Confirm reviewed supplier catalog' })
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: ConfirmSupplierCatalogDto,
  ) {
    return this.service.confirm(user, id, dto);
  }

  @Patch(':id')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Update supplier catalog metadata' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateSupplierCatalogDto,
  ) {
    return this.service.update(user, id, dto);
  }

  @Post(':id/retry')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @RequirePermission('catalog.update')
  @ApiOperation({
    summary: 'Retry AI extraction for a failed supplier catalog',
  })
  retry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.retry(user, id);
  }

  @Patch(':id/products/:productId')
  @RequirePermission('catalog.update')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Update a product in the supplier catalog — supports image file via `image` field, description, searchable catalog dropdown',
  })
  async updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Param('productId', ParseCuidPipe) productId: string,
    @Body() dto: UpdateSupplierCatalogProductDto,
    @UploadedFile() image?: MulterFile,
  ) {
    if (image?.buffer) {
      const saved = await this.uploadsService.saveSupplierProductImage(image);
      (dto as any).imageUrl = saved.url;
    }
    return this.service.updateProduct(user, catalogId, productId, dto);
  }

  @Post(':id/products')
  @RequirePermission('catalog.update')
  @RequireFeature('supplier_products')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Add a product to the supplier catalog — supports image file via `image` field, description',
  })
  async addProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Body() dto: AddSupplierCatalogProductDto,
    @UploadedFile() image?: MulterFile,
  ) {
    if (image?.buffer) {
      const saved = await this.uploadsService.saveSupplierProductImage(image);
      (dto as any).imageUrl = saved.url;
    }
    return this.service.addProduct(user, catalogId, dto);
  }

  @Delete(':id')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Delete supplier catalog and all its products' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.remove(user, id);
  }

  @Delete(':id/products/:productId')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Remove a product from the supplier catalog' })
  removeProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Param('productId', ParseCuidPipe) productId: string,
  ) {
    return this.service.removeProduct(user, catalogId, productId);
  }
}
