import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { RequireFeature } from '@/common/decorators/require-feature.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { ExternalSuppliersService } from './external-suppliers.service';
import { CreateExternalSupplierDto } from './dto/create-external-supplier.dto';
import { UpdateExternalSupplierDto } from './dto/update-external-supplier.dto';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

@ApiTags('external-suppliers')
@Controller('external-suppliers')
@MarketplaceAccess()
export class ExternalSuppliersController {
  constructor(private readonly service: ExternalSuppliersService) {}

  @Post()
  @RequirePermission('catalog.create')
  @RequireFeature('supplier_management')
  @ApiOperation({ summary: 'Create an external supplier for the pharmacy' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExternalSupplierDto,
  ) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('catalog.create')
  @ApiOperation({ summary: 'Update an external supplier' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateExternalSupplierDto,
  ) {
    return this.service.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('catalog.create')
  @ApiOperation({ summary: 'Soft-delete an external supplier' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.remove(user, id);
  }
}
