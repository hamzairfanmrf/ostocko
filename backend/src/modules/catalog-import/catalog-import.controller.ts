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
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { CatalogImportService } from './catalog-import.service';
import { UploadsService } from '@/modules/uploads/uploads.service';
import { CreateCatalogDto } from './dto/create-catalog.dto';
import { ListCatalogQueryDto } from './dto/list-catalog-query.dto';
import { ListCatalogProductsQueryDto } from './dto/list-catalog-products-query.dto';
import { ConfirmCatalogDto } from './dto/confirm-catalog.dto';
import { UpdateCatalogDto } from './dto/update-catalog.dto';
import { UpdateCatalogProductDto } from './dto/update-catalog-product.dto';
import { AddCatalogProductDto } from './dto/add-catalog-product.dto';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { CatalogResponseDto } from './dto/catalog-response.dto';
import type { CatalogProductResponseDto } from './dto/catalog-product-response.dto';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';
import type { PaginatedResult } from '@/common/types/paginated-response.type';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 20;

@ApiTags('catalog-imports')
@Controller('catalog-imports')
@MarketplaceAccess()
export class CatalogImportController {
  constructor(
    private readonly catalogService: CatalogImportService,
    private readonly uploadsService: UploadsService,
  ) {}

  @Post()
  @RequirePermission('catalog.create')
  @RequireFeature('catalog_import')
  @UseInterceptors(
    // A supplier often sends a listing as a batch of screenshots.
    FilesInterceptor('file', MAX_FILES, {
      limits: { fileSize: MAX_FILE_SIZE },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Create catalog import (upload file or submit text)',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCatalogDto,
    @UploadedFiles() files?: MulterFile[],
  ): Promise<CatalogResponseDto> {
    return this.catalogService.create(user, dto, files);
  }

  @Get('capabilities')
  @RequirePermission('catalog.read')
  @ApiOperation({
    summary: 'Which kinds of listing can be imported right now',
  })
  capabilities() {
    return this.catalogService.capabilities();
  }

  @Get()
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'List catalog imports for own pharmacy' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListCatalogQueryDto,
  ): Promise<PaginatedResult<CatalogResponseDto>> {
    return this.catalogService.list(user, query);
  }

  @Get('external-supplier/:externalSupplierId/products')
  @RequirePermission('catalog.read')
  @ApiOperation({
    summary:
      'List products across all catalogs for an external supplier (unified, paginated, grid-ready)',
  })
  listExternalSupplierProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('externalSupplierId', ParseCuidPipe) externalSupplierId: string,
    @Query() query: ListCatalogProductsQueryDto,
  ): Promise<PaginatedResult<CatalogProductResponseDto>> {
    return this.catalogService.listExternalSupplierProducts(
      user,
      externalSupplierId,
      query,
    );
  }

  @Get(':id')
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'Get catalog import details with products' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ): Promise<CatalogResponseDto> {
    return this.catalogService.getById(user, id);
  }

  @Get(':id/products')
  @RequirePermission('catalog.read')
  @ApiOperation({ summary: 'List products for a catalog import (paginated)' })
  getProducts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query() query: ListCatalogProductsQueryDto,
  ): Promise<PaginatedResult<CatalogProductResponseDto>> {
    return this.catalogService.getProducts(user, id, query);
  }

  @Patch(':id/confirm')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Confirm reviewed catalog import' })
  confirm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: ConfirmCatalogDto,
  ): Promise<CatalogResponseDto> {
    return this.catalogService.confirm(user, id, dto);
  }

  @Patch(':id')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Update catalog import metadata (supplier info)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateCatalogDto,
  ): Promise<CatalogResponseDto> {
    return this.catalogService.update(user, id, dto);
  }

  @Post(':id/retry')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Retry AI extraction for a failed catalog import' })
  retry(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ): Promise<CatalogResponseDto> {
    return this.catalogService.retry(user, id);
  }

  @Patch(':id/products/:productId')
  @RequirePermission('catalog.update')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Update a product in the catalog import — supports image file via `image` field',
  })
  async updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Param('productId', ParseCuidPipe) productId: string,
    @Body() dto: UpdateCatalogProductDto,
    @UploadedFile() image?: MulterFile,
  ): Promise<CatalogProductResponseDto> {
    if (image?.buffer) {
      const saved = await this.uploadsService.saveSupplierProductImage(image);
      (dto as any).imageUrl = saved.url;
    }
    return this.catalogService.updateProduct(user, catalogId, productId, dto);
  }

  @Post(':id/products')
  @RequirePermission('catalog.update')
  @RequireFeature('catalog_import')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Add a product to the catalog import — supports image file via `image` field',
  })
  async addProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Body() dto: AddCatalogProductDto,
    @UploadedFile() image?: MulterFile,
  ): Promise<CatalogProductResponseDto> {
    if (image?.buffer) {
      const saved = await this.uploadsService.saveSupplierProductImage(image);
      (dto as any).imageUrl = saved.url;
    }
    return this.catalogService.addProduct(user, catalogId, dto);
  }

  @Delete(':id')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Delete catalog import and all its products' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ): Promise<void> {
    return this.catalogService.remove(user, id);
  }

  @Delete(':id/products/:productId')
  @RequirePermission('catalog.update')
  @ApiOperation({ summary: 'Remove a product from the catalog import' })
  removeProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) catalogId: string,
    @Param('productId', ParseCuidPipe) productId: string,
  ): Promise<void> {
    return this.catalogService.removeProduct(user, catalogId, productId);
  }
}
