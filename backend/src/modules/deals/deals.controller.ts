import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { DealsService } from './deals.service';
import { ListDealsQueryDto } from './dto/list-deals-query.dto';

@ApiTags('deals')
@Controller('deals')
@MarketplaceAccess()
export class DealsController {
  constructor(private readonly service: DealsService) {}

  @Get()
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'Short-dated / clearance deals from discoverable suppliers',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListDealsQueryDto,
  ) {
    return this.service.list(user, query);
  }
}
