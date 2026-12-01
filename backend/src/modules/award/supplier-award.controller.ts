import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { AwardReadService } from './award-read.service';
import { ListAwardQueryDto } from './dto/list-award-query.dto';

/**
 * Supplier-facing awards list.
 * Uses 'supplier/awards' prefix (distinct from the pharmacy-side 'awards' prefix on
 * AwardOutcomeController) to prevent future route collisions between the two controllers
 * that previously both sat under the shared 'awards' root.
 */
@ApiTags('awards')
@Controller('supplier/awards')
@MarketplaceAccess()
export class SupplierAwardController {
  constructor(private readonly awardReadService: AwardReadService) {}

  @Get()
  @RequirePermission('award.read')
  @ApiOperation({
    summary: 'List awards received by the authenticated supplier',
  })
  listOwn(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAwardQueryDto,
  ) {
    return this.awardReadService.listOwn(user, query);
  }
}
