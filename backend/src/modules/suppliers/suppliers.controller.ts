import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { SuppliersService } from './suppliers.service';
import { ListSuppliersQueryDto } from './dto/list-suppliers-query.dto';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

@ApiTags('suppliers')
@Controller('suppliers')
@MarketplaceAccess()
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'List suppliers',
    description:
      'Returns platform-registered and/or external suppliers with pagination, ' +
      'sorting, and search. Pass ?type=PLATFORM or ?type=EXTERNAL to filter.',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListSuppliersQueryDto,
  ) {
    const pharmacyId = requireOrgId(user);
    return this.suppliersService.list(pharmacyId, query);
  }

  @Get('recent')
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'List recently-quoted suppliers',
    description:
      "Suppliers that submitted a quotation for one of this pharmacy's RFQs, " +
      'most recent first. Used by the urgent-request quick supplier picker.',
  })
  listRecent(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ) {
    const pharmacyId = requireOrgId(user);
    const parsed = Number.parseInt(limit ?? '', 10);
    return this.suppliersService.listRecent(
      pharmacyId,
      Number.isFinite(parsed) ? parsed : undefined,
    );
  }

  @Get(':id')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Get a single supplier by ID' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    const pharmacyId = requireOrgId(user);
    return this.suppliersService.getById(pharmacyId, id);
  }
}
